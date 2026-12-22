import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { AppError, badRequest, conflict, pgCode } from "../errors";
import { getCart, type CartView } from "./cart";
import { getSettings, notify, outletStaffIds, signal } from "./platform";
import { outletSlotBoard, reserveSlot, type SlotBoard } from "./slots";
import { transaction, type After } from "./tx";
import { computeTotals, evaluatePromotion, type PromotionRule, type Totals } from "@/lib/pricing";
import { mapDistanceMetres } from "@/lib/delivery-state";
import { newOrderNumber, newOtp, newPickupToken, newShortCode } from "@/lib/codes";
import { addMinutes, fmtTime } from "@/lib/time";
import type { Fulfilment, PaymentMethod } from "@/lib/constants";
import type { Settings } from "@/lib/settings";

export interface DeliveryOption {
  locationId: string;
  name: string;
  kind: string;
  zoneName: string;
  fee: number;
  etaMinutes: number;
  distanceM: number;
  eligible: boolean;
  reason?: string;
  savedLabel?: string;
  savedNote?: string | null;
}

export interface CheckoutContext {
  cart: CartView;
  board: SlotBoard;
  pickupLocation: { id: string; name: string; description: string | null } | null;
  deliveryEnabled: boolean;
  deliveryOptions: DeliveryOption[];
  coinsBalance: number;
  mealPass: { active: boolean; pct: number; maxDiscount: number };
  settings: Settings;
  serviceFee: number;
  offers: { code: string; title: string; description: string | null }[];
}

export async function coinsBalance(q: Queryable, userId: string): Promise<number> {
  const r = await q.one<{ n: number }>(`select coalesce(sum(coins), 0)::int as n from rewards_transactions where user_id = $1`, [userId]);
  return r?.n ?? 0;
}

export async function hasMealPass(q: Queryable, userId: string): Promise<boolean> {
  return Boolean(await q.one(`select 1 from subscriptions where user_id = $1 and status = 'active' and renews_at > now()`, [userId]));
}

export async function deliveryOptions(q: Queryable, userId: string, outletId: string, settings: Settings): Promise<DeliveryOption[]> {
  const origin = await q.one<{ map_x: number; map_y: number }>(`select l.map_x, l.map_y from outlets o join campus_locations l on l.id = o.location_id where o.id = $1`, [outletId]);
  const rows = await q.query<{ id: string; name: string; kind: string; map_x: number; map_y: number; zone_name: string | null; delivery_fee: number | null; eta_minutes: number | null; max_distance_m: number | null; zone_active: boolean | null; label: string | null; note: string | null }>(
    `select l.id, l.name, l.kind, l.map_x, l.map_y, z.name as zone_name, z.delivery_fee, z.eta_minutes, z.max_distance_m, z.is_active as zone_active, a.label, a.note
       from campus_locations l
       join outlets o on o.id = $2 and o.campus_id = l.campus_id
       left join delivery_zones z on z.id = l.zone_id
       left join lateral (select label, note from user_addresses ua where ua.user_id = $1 and ua.location_id = l.id order by is_default desc limit 1) a on true
      where l.is_active and l.is_delivery_point
      order by (a.label is null), l.name`,
    [userId, outletId],
  );
  return rows.map((r) => {
    const distanceM = origin ? mapDistanceMetres({ x: origin.map_x, y: origin.map_y }, { x: r.map_x, y: r.map_y }) : 0;
    const limit = Math.min(r.max_distance_m ?? settings.delivery_max_distance_m, settings.delivery_max_distance_m);
    let reason: string | undefined;
    if (!r.zone_name || r.zone_active === false) reason = "No delivery zone covers this location";
    else if (distanceM > limit) reason = `Beyond the ${limit} m delivery limit for this outlet`;
    return {
      locationId: r.id, name: r.name, kind: r.kind, zoneName: r.zone_name ?? "—", fee: r.delivery_fee ?? settings.default_delivery_fee, etaMinutes: r.eta_minutes ?? 15,
      distanceM, eligible: !reason, reason, savedLabel: r.label ?? undefined, savedNote: r.note,
    };
  });
}

export async function checkoutContext(q: Queryable, actor: Actor): Promise<CheckoutContext | null> {
  const cart = await getCart(q, actor.id);
  if (!cart || !cart.lines.length) return null;
  const settings = await getSettings(q);
  const [board, pickup, campus, coins, pass, offers] = await Promise.all([
    outletSlotBoard(q, cart.outlet.id, { prepMinutes: cart.maxPrepMinutes }),
    q.one<{ id: string; name: string; description: string | null }>(`select l.id, l.name, l.description from outlets o join campus_locations l on l.id = o.location_id where o.id = $1`, [cart.outlet.id]),
    q.one<{ delivery_enabled: boolean; service_fee: number }>(`select delivery_enabled, service_fee from campuses where id = $1`, [cart.outlet.campusId]),
    coinsBalance(q, actor.id),
    hasMealPass(q, actor.id),
    q.query<{ code: string; title: string; description: string | null }>(
      `select code, title, description from promotions where is_active and starts_at <= now() and (ends_at is null or ends_at > now())
         and (outlet_id = $1 or (outlet_id is null and (campus_id is null or campus_id = $2))) order by discount_value desc limit 4`,
      [cart.outlet.id, cart.outlet.campusId],
    ),
  ]);
  const deliveryEnabled = Boolean(campus?.delivery_enabled && cart.outlet.supportsDelivery);
  return {
    cart, board, pickupLocation: pickup, deliveryEnabled,
    deliveryOptions: deliveryEnabled ? await deliveryOptions(q, actor.id, cart.outlet.id, settings) : [],
    coinsBalance: coins,
    mealPass: { active: pass, pct: settings.meal_pass_discount_pct, maxDiscount: settings.meal_pass_max_discount },
    settings,
    serviceFee: campus?.service_fee ?? settings.default_service_fee,
    offers,
  };
}

// ---------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------
export async function loadPromotion(q: Queryable, code: string, userId: string): Promise<PromotionRule | null> {
  const p = await q.one<{ id: string; code: string; title: string; discount_type: "percent" | "flat"; discount_value: number; max_discount: number | null; min_order_value: number; starts_at: Date; ends_at: Date | null; is_active: boolean; usage_limit_total: number | null; usage_limit_per_user: number; campus_id: string | null; outlet_id: string | null; used_total: number; used_by_user: number }>(
    `select p.*,
            (select count(*) from promotion_redemptions r where r.promotion_id = p.id and r.status = 'applied') as used_total,
            (select count(*) from promotion_redemptions r where r.promotion_id = p.id and r.user_id = $2 and r.status = 'applied') as used_by_user
       from promotions p where p.code = $1`,
    [code.trim().toUpperCase(), userId],
  );
  if (!p) return null;
  return {
    id: p.id, code: p.code, title: p.title, discountType: p.discount_type, discountValue: p.discount_value, maxDiscount: p.max_discount, minOrderValue: p.min_order_value,
    startsAt: p.starts_at, endsAt: p.ends_at, isActive: p.is_active, usageLimitTotal: p.usage_limit_total, usageLimitPerUser: p.usage_limit_per_user,
    campusId: p.campus_id, outletId: p.outlet_id, usedTotal: p.used_total, usedByUser: p.used_by_user,
  };
}

// ---------------------------------------------------------------------
// Quote (preview) — same maths as placeOrder
// ---------------------------------------------------------------------
export interface QuoteInput {
  fulfilment: Fulfilment;
  deliveryLocationId?: string | null;
  promoCode?: string | null;
  useCoins?: boolean;
}

export interface Quote {
  totals: Totals;
  promo: { code: string; ok: boolean; message: string } | null;
  delivery: DeliveryOption | null;
  coinsBalance: number;
}

async function price(q: Queryable, actor: Actor, cart: CartView, input: QuoteInput, settings: Settings, now: Date) {
  const campus = await q.one<{ service_fee: number; delivery_enabled: boolean }>(`select service_fee, delivery_enabled from campuses where id = $1`, [cart.outlet.campusId]);
  let delivery: DeliveryOption | null = null;
  if (input.fulfilment === "delivery") {
    if (!campus?.delivery_enabled || !cart.outlet.supportsDelivery) throw badRequest("Campus delivery isn't available for this outlet.");
    if (!input.deliveryLocationId) throw badRequest("Choose where on campus to deliver.");
    const opts = await deliveryOptions(q, actor.id, cart.outlet.id, settings);
    delivery = opts.find((o) => o.locationId === input.deliveryLocationId) ?? null;
    if (!delivery) throw badRequest("That delivery location isn't available.");
    if (!delivery.eligible) throw badRequest(delivery.reason ?? "Delivery isn't available to that location.");
  } else if (!cart.outlet.supportsPickup) throw badRequest("This outlet only delivers.");

  let promo: Quote["promo"] = null;
  let promoRule: PromotionRule | null = null;
  let promoDiscount = 0;
  if (input.promoCode?.trim()) {
    const code = input.promoCode.trim().toUpperCase();
    promoRule = await loadPromotion(q, code, actor.id);
    if (!promoRule) promo = { code, ok: false, message: "That code isn't valid." };
    else {
      const r = evaluatePromotion(promoRule, { subtotal: cart.subtotal, campusId: cart.outlet.campusId, outletId: cart.outlet.id, now });
      if (r.ok) {
        promoDiscount = r.discount;
        promo = { code, ok: true, message: `${promoRule.title} applied` };
      } else {
        promo = { code, ok: false, message: r.reason };
        promoRule = null;
      }
    }
  }
  const [coins, pass] = await Promise.all([coinsBalance(q, actor.id), hasMealPass(q, actor.id)]);
  const totals = computeTotals({
    subtotal: cart.subtotal, packagingFee: cart.outlet.packagingFee, serviceFee: campus?.service_fee ?? settings.default_service_fee, deliveryFee: delivery?.fee ?? 0,
    taxRatePct: settings.tax_rate_pct, promoDiscount, mealPass: { active: pass, pct: settings.meal_pass_discount_pct, maxDiscount: settings.meal_pass_max_discount },
    coins: { available: coins, use: Boolean(input.useCoins), maxRedeemPct: settings.rewards_max_redeem_pct },
  });
  return { totals, promo, promoRule, delivery, coins };
}

export async function quote(q: Queryable, actor: Actor, input: QuoteInput): Promise<Quote> {
  const cart = await getCart(q, actor.id);
  if (!cart || !cart.lines.length) throw badRequest("Your cart is empty.");
  const settings = await getSettings(q);
  const r = await price(q, actor, cart, input, settings, new Date());
  return { totals: r.totals, promo: r.promo, delivery: r.delivery, coinsBalance: r.coins };
}

// ---------------------------------------------------------------------
// Place order
// ---------------------------------------------------------------------
export interface PlaceOrderInput extends QuoteInput {
  idempotencyKey: string;
  slotStart: string | "asap";
  deliveryNote?: string | null;
  paymentMethod: PaymentMethod;
  specialInstructions?: string | null;
  /** Demo only: lets presenters show a declined simulated payment. */
  simulatePaymentFailure?: boolean;
}

export interface PlacedOrder {
  orderId: string;
  orderNumber: string;
  replayed: boolean;
}

export async function placeOrder(actor: Actor, input: PlaceOrderInput): Promise<PlacedOrder> {
  if (actor.role !== "student") throw badRequest("Only student accounts can place orders.");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(input.idempotencyKey)) throw badRequest("Invalid checkout session. Refresh and try again.");
  try {
    return await transaction((q, after) => placeOrderTx(q, after, actor, input));
  } catch (e) {
    // Same key submitted twice concurrently: return the order the first request created.
    if (pgCode(e) === "23505") {
      const existing = await transaction((q) => q.one<{ id: string; order_number: string }>(`select id, order_number from orders where student_id = $1 and idempotency_key = $2`, [actor.id, input.idempotencyKey]));
      if (existing) return { orderId: existing.id, orderNumber: existing.order_number, replayed: true };
    }
    throw e;
  }
}

async function placeOrderTx(q: Queryable, after: After, actor: Actor, input: PlaceOrderInput): Promise<PlacedOrder> {
  const now = new Date();
  // 1. Idempotency: a retried submit returns the original order.
  const prior = await q.one<{ id: string; order_number: string }>(`select id, order_number from orders where student_id = $1 and idempotency_key = $2`, [actor.id, input.idempotencyKey]);
  if (prior) return { orderId: prior.id, orderNumber: prior.order_number, replayed: true };

  // 2. Lock the cart so parallel submits serialise.
  const locked = await q.one(`select user_id from carts where user_id = $1 for update`, [actor.id]);
  const cart = locked ? await getCart(q, actor.id) : null;
  if (!cart || !cart.lines.length) throw badRequest("Your cart is empty.");
  if (cart.issues.length) throw badRequest(cart.issues[0]);
  const settings = await getSettings(q);

  // 3. Student limits.
  const campus = await q.one<{ is_active: boolean; max_active_orders_per_student: number }>(`select is_active, max_active_orders_per_student from campuses where id = $1`, [cart.outlet.campusId]);
  if (!campus?.is_active) throw badRequest("Ordering is paused on this campus.");
  const active = await q.one<{ n: number }>(`select count(*) as n from orders where student_id = $1 and status in ('placed','accepted','preparing','ready','out_for_delivery')`, [actor.id]);
  if ((active?.n ?? 0) >= campus.max_active_orders_per_student) throw badRequest(`You already have ${active!.n} active orders. Collect one before placing another.`);
  if (input.paymentMethod === "cash" && !cart.outlet.acceptsCash) throw badRequest("This outlet doesn't accept pay-at-counter.");
  if (input.paymentMethod === "cash" && input.fulfilment === "delivery") throw badRequest("Campus delivery needs prepaid UPI or card.");

  // 4. Price from the database (never from the browser).
  const priced = await price(q, actor, cart, input, settings, now);
  if (input.promoCode?.trim() && !priced.promo?.ok) throw badRequest(priced.promo?.message ?? "That code can't be applied.");

  // 5. Simulated payment happens before anything is written.
  if (input.simulatePaymentFailure && input.paymentMethod !== "cash") {
    throw new AppError("Simulated payment was declined. No money moved and no order was created — try again.", "bad_request", { reason: "payment_failed" });
  }

  // 6. Reserve the slot atomically.
  const board = await outletSlotBoard(q, cart.outlet.id, { prepMinutes: cart.maxPrepMinutes, now });
  let wanted: Date;
  if (input.slotStart === "asap") {
    const rec = board.slots.find((s) => s.recommended);
    if (!rec) throw conflict("No pickup slots are left for today at this outlet.");
    wanted = rec.start;
  } else {
    wanted = new Date(input.slotStart);
    if (Number.isNaN(wanted.getTime())) throw badRequest("Choose a valid slot.");
  }
  const { slotId } = await reserveSlot(q, cart.outlet.id, board, wanted);

  // 7. Write the order.
  const orderId = crypto.randomUUID();
  const orderNumber = newOrderNumber();
  const t = priced.totals;
  const paid = input.paymentMethod !== "cash";
  const pickupLoc = await q.one<{ location_id: string | null }>(`select location_id from outlets where id = $1`, [cart.outlet.id]);
  const zone = priced.delivery ? await q.one<{ zone_id: string }>(`select zone_id from campus_locations where id = $1`, [priced.delivery.locationId]) : null;
  await q.query(
    `insert into orders(id, order_number, student_id, outlet_id, campus_id, fulfilment, status, slot_id, scheduled_for, is_asap, pickup_location_id,
                        delivery_location_id, delivery_zone_id, delivery_note, estimated_delivery_at, subtotal, discount, meal_pass_discount, packaging_fee,
                        service_fee, delivery_fee, tax, coins_redeemed, total, promotion_id, payment_method, payment_status, special_instructions, idempotency_key, placed_at)
     values ($1,$2,$3,$4,$5,$6,'placed',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28, now())`,
    [
      orderId, orderNumber, actor.id, cart.outlet.id, cart.outlet.campusId, input.fulfilment, slotId, wanted, input.slotStart === "asap", pickupLoc?.location_id ?? null,
      priced.delivery?.locationId ?? null, zone?.zone_id ?? null, input.deliveryNote?.trim().slice(0, 200) || null,
      priced.delivery ? addMinutes(wanted, priced.delivery.etaMinutes) : null, t.subtotal, t.promoDiscount, t.mealPassDiscount, t.packagingFee, t.serviceFee, t.deliveryFee,
      t.tax, t.coinsRedeemed, t.total, priced.promoRule?.id ?? null, input.paymentMethod, paid ? "paid" : "pending", input.specialInstructions?.trim().slice(0, 300) || null,
      input.idempotencyKey,
    ],
  );
  for (const l of cart.lines) {
    const oiId = crypto.randomUUID();
    const meta = await q.one<{ food_category: string }>(`select food_category from menu_items where id = $1`, [l.menuItemId]);
    await q.query(
      `insert into order_items(id, order_id, menu_item_id, item_name, variant_name, is_veg, food_category, unit_price, quantity, line_total, instructions)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [oiId, orderId, l.menuItemId, l.name, l.variant?.name ?? null, l.isVeg, meta?.food_category ?? null, l.unitPrice, l.quantity, l.lineTotal, l.instructions],
    );
    for (const a of l.addons) await q.query(`insert into order_item_addons(order_item_id, addon_id, name, price) values ($1,$2,$3,$4)`, [oiId, a.id, a.name, a.price]);
  }
  await q.query(`insert into order_status_history(order_id, from_status, to_status, actor_id, actor_role, note) values ($1, null, 'placed', $2, 'student', $3)`, [
    orderId, actor.id, `${input.fulfilment === "pickup" ? "Pickup" : "Delivery"} slot ${fmtTime(wanted)}`,
  ]);
  await q.query(`insert into payments(order_id, method, provider, status, amount, reference) values ($1, $2, 'demo_simulated', $3, $4, $5)`, [
    orderId, input.paymentMethod, paid ? "succeeded" : "pending", t.total, `DEMO-${orderNumber}`,
  ]);
  // Single-use QR token (pickup orders: shown to the student; delivery orders: shown to the partner at the counter).
  // A savepoint lets us retry the (astronomically unlikely) short-code collision without aborting the order.
  for (let attempt = 0; ; attempt++) {
    await q.query(`savepoint pickup_token`);
    try {
      await q.query(`insert into pickup_tokens(order_id, token, short_code) values ($1, $2, $3)`, [orderId, newPickupToken(), newShortCode()]);
      await q.query(`release savepoint pickup_token`);
      break;
    } catch (e) {
      await q.query(`rollback to savepoint pickup_token`);
      if (pgCode(e) !== "23505" || attempt > 3) throw e;
    }
  }
  if (input.fulfilment === "delivery") await q.query(`insert into delivery_tokens(order_id, code) values ($1, $2)`, [orderId, newOtp()]);
  if (priced.promoRule) await q.query(`insert into promotion_redemptions(promotion_id, order_id, user_id, discount_amount) values ($1,$2,$3,$4)`, [priced.promoRule.id, orderId, actor.id, t.promoDiscount]);
  if (t.coinsRedeemed > 0) await q.query(`insert into rewards_transactions(user_id, order_id, kind, coins, description) values ($1,$2,'redeem',$3,$4)`, [actor.id, orderId, -t.coinsRedeemed, `Redeemed on ${orderNumber}`]);
  await q.query(`delete from cart_items where user_id = $1`, [actor.id]);
  await q.query(`delete from carts where user_id = $1`, [actor.id]);

  // 8. Tell the people who need to know.
  const itemsText = cart.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ");
  await notify(q, after, [actor.id], { kind: "order_placed", title: `Order ${orderNumber} placed`, body: `${cart.outlet.name} · ${input.fulfilment === "pickup" ? "pickup" : "delivery"} at ${fmtTime(wanted)}`, link: `/orders/${orderId}`, orderId });
  await notify(q, after, await outletStaffIds(q, cart.outlet.id), { kind: "order_new", title: `New order ${orderNumber}`, body: `${itemsText} · ${input.fulfilment} · ${fmtTime(wanted)}`, link: `/merchant/orders/${orderId}`, orderId });
  signal(after, "order.changed", { roles: input.fulfilment === "delivery" ? ["admin", "delivery_partner"] : ["admin"] });
  return { orderId, orderNumber, replayed: false };
}
