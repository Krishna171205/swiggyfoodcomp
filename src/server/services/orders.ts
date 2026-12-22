import QRCode from "qrcode";
import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { adminIds, audit, getSettings, notify, outletStaffIds, signal } from "./platform";
import { assertOutletStaff, releaseSlot } from "./slots";
import type { After } from "./tx";
import { checkOrderTransition, statusLabel, studentCanCancel, unacceptedPastSlot, isRunningLate, STATUS_TIMESTAMP_COLUMN, ACTIVE_STATUSES, type TransitionActor } from "@/lib/order-state";
import { coinsEarned } from "@/lib/pricing";
import { parsePickupInput, qrPayload } from "@/lib/codes";
import { fmtTime } from "@/lib/time";
import type { Fulfilment, OrderStatus } from "@/lib/constants";

export interface OrderRow {
  id: string;
  order_number: string;
  student_id: string;
  outlet_id: string;
  campus_id: string;
  fulfilment: Fulfilment;
  status: OrderStatus;
  slot_id: string | null;
  scheduled_for: Date;
  placed_at: Date;
  subtotal: number;
  discount: number;
  meal_pass_discount: number;
  coins_redeemed: number;
  total: number;
  payment_method: string;
  payment_status: string;
  promotion_id: string | null;
}

export async function lockOrder(q: Queryable, orderId: string): Promise<OrderRow> {
  const o = await q.one<OrderRow>(`select * from orders where id = $1 for update`, [orderId]);
  if (!o) throw notFound("Order");
  return o;
}

interface TransitionOpts {
  note?: string | null;
  verified?: "pickup_code" | "delivery_otp";
  cancelReason?: string | null;
}

/**
 * The only function that changes orders.status. Validates the move against
 * the state machine, stamps the timestamp, writes history, and applies the
 * side effects (slot release, refunds, coins, notifications).
 */
export async function applyTransition(q: Queryable, after: After, actor: Actor | null, order: OrderRow, to: OrderStatus, opts: TransitionOpts = {}) {
  const role: TransitionActor = actor?.role ?? "system";
  const check = checkOrderTransition({ from: order.status, to, actor: role, fulfilment: order.fulfilment, verified: opts.verified });
  if (!check.ok) throw conflict(check.reason);
  if (to === "cancelled" && !opts.cancelReason?.trim()) throw badRequest("Please give a reason for cancelling.");

  const tsCol = STATUS_TIMESTAMP_COLUMN[to];
  await q.query(
    `update orders set status = $2${tsCol ? `, ${tsCol} = now()` : ""}${to === "cancelled" ? `, cancel_reason = $3, cancelled_by_role = $4` : ""} where id = $1`,
    to === "cancelled" ? [order.id, to, opts.cancelReason!.trim(), role] : [order.id, to],
  );
  await q.query(`insert into order_status_history(order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,$3,$4,$5,$6)`, [
    order.id, order.status, to, actor?.id ?? null, role, to === "cancelled" ? opts.cancelReason : (opts.note ?? null),
  ]);

  const outlet = await q.one<{ name: string }>(`select name from outlets where id = $1`, [order.outlet_id]);
  const staff = await outletStaffIds(q, order.outlet_id);
  const partner = await q.one<{ partner_id: string; id: string; status: string }>(
    `select partner_id, id, status from delivery_assignments where order_id = $1 and status in ('assigned','accepted','at_merchant','picked_up','en_route','at_customer') limit 1`,
    [order.id],
  );
  const link = `/orders/${order.id}`;

  if (to === "cancelled") {
    await releaseSlot(q, order.slot_id);
    await q.query(`update pickup_tokens set status = 'revoked' where order_id = $1 and status = 'active'`, [order.id]);
    await q.query(`update promotion_redemptions set status = 'reversed' where order_id = $1`, [order.id]);
    if (order.coins_redeemed > 0) {
      await q.query(`insert into rewards_transactions(user_id, order_id, kind, coins, description) values ($1,$2,'reversal',$3,$4)`, [order.student_id, order.id, order.coins_redeemed, `Coins returned — ${order.order_number} cancelled`]);
    }
    if (order.payment_status === "paid") {
      const pay = await q.one<{ id: string }>(`select id from payments where order_id = $1 order by created_at desc limit 1`, [order.id]);
      await q.query(`insert into refunds(order_id, payment_id, amount, reason, status, requested_by, processed_by, note, processed_at) values ($1,$2,$3,$4,'processed',$5,$5,'Automatic simulated refund on cancellation', now())`, [
        order.id, pay?.id ?? null, order.total, opts.cancelReason, actor?.id ?? null,
      ]);
      await q.query(`update payments set status = 'refunded' where order_id = $1`, [order.id]);
      await q.query(`update orders set payment_status = 'refunded' where id = $1`, [order.id]);
    } else {
      await q.query(`update payments set status = 'failed' where order_id = $1 and status = 'pending'`, [order.id]);
      await q.query(`update orders set payment_status = 'failed' where id = $1 and payment_status = 'pending'`, [order.id]);
    }
    if (partner) {
      await q.query(`update delivery_assignments set status = 'cancelled', cancel_reason = $2, ended_at = now() where id = $1`, [partner.id, `Order cancelled: ${opts.cancelReason}`]);
      await q.query(`insert into delivery_status_history(assignment_id, order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,$3,'cancelled',$4,$5,'Order cancelled')`, [partner.id, order.id, partner.status, actor?.id ?? null, role]);
      await notify(q, after, [partner.partner_id], { kind: "delivery_cancelled", title: `Delivery for ${order.order_number} cancelled`, body: "The order was cancelled. No action needed.", link: "/delivery", orderId: order.id });
    }
    await notify(q, after, [order.student_id], {
      kind: "order_cancelled", title: `Order ${order.order_number} cancelled`,
      body: `${opts.cancelReason}${order.payment_status === "paid" ? " · Simulated refund issued." : ""}`, link, orderId: order.id,
    });
    if (role !== "merchant") await notify(q, after, staff, { kind: "order_cancelled", title: `${order.order_number} was cancelled`, body: opts.cancelReason ?? undefined, link: `/merchant/orders/${order.id}`, orderId: order.id });
  }

  if (to === "completed") {
    if (order.payment_method === "cash") {
      await q.query(`update orders set payment_status = 'paid' where id = $1`, [order.id]);
      await q.query(`update payments set status = 'succeeded' where order_id = $1`, [order.id]);
    }
    const settings = await getSettings(q);
    const coins = coinsEarned(order.subtotal - order.discount - order.meal_pass_discount, settings.rewards_earn_pct);
    if (coins > 0) await q.query(`insert into rewards_transactions(user_id, order_id, kind, coins, description) values ($1,$2,'earn',$3,$4)`, [order.student_id, order.id, coins, `Earned on ${order.order_number}`]);
  }

  const studentMsg: Partial<Record<OrderStatus, { title: string; body: string }>> = {
    accepted: { title: `${outlet?.name} accepted your order`, body: `${order.order_number} is confirmed for ${fmtTime(order.scheduled_for)}.` },
    preparing: { title: "Your food is being prepared", body: `${outlet?.name} started cooking ${order.order_number}.` },
    ready: order.fulfilment === "pickup" ? { title: "Ready for pickup!", body: `Show your QR at ${outlet?.name} to collect ${order.order_number}.` } : { title: "Packed and ready for dispatch", body: `${order.order_number} is waiting for a delivery partner.` },
    out_for_delivery: { title: "Out for delivery", body: `Your partner picked up ${order.order_number}. Keep your OTP handy.` },
    completed: order.fulfilment === "pickup" ? { title: "Order collected", body: `Enjoy! ${order.order_number} is complete.` } : { title: "Delivered", body: `${order.order_number} was delivered. Enjoy your meal!` },
  };
  const m = studentMsg[to];
  if (m) await notify(q, after, [order.student_id], { kind: `order_${to}`, title: m.title, body: m.body, link, orderId: order.id });
  if (to === "ready" && order.fulfilment === "delivery") {
    if (partner) await notify(q, after, [partner.partner_id], { kind: "delivery_ready", title: `${order.order_number} is ready at ${outlet?.name}`, body: "Head to the counter for handoff.", link: `/delivery/assignments/${partner.id}`, orderId: order.id });
    else signal(after, "delivery.pool", { roles: ["delivery_partner", "admin"] });
  }
  signal(after, "order.changed", { userIds: [order.student_id, ...staff, partner?.partner_id], roles: ["admin"] });
  if (order.fulfilment === "delivery") signal(after, "delivery.pool", { roles: ["delivery_partner"] });
  if (actor?.role === "admin") await audit(q, actor, `order.${to}`, "order", order.id, { before: { status: order.status }, after: { status: to }, metadata: { reason: opts.cancelReason ?? opts.note ?? null } });
}

// ---------------------------------------------------------------------
// Merchant / admin actions
// ---------------------------------------------------------------------
export async function merchantTransition(q: Queryable, after: After, actor: Actor, orderId: string, to: "accepted" | "preparing" | "ready" | "cancelled", reason?: string | null) {
  const order = await lockOrder(q, orderId);
  await assertOutletStaff(q, actor, order.outlet_id);
  if (to === "preparing") {
    // Capacity guard: don't start more than the kitchen can cook at once.
    const o = await q.one<{ max_concurrent_preparing: number }>(`select max_concurrent_preparing from outlets where id = $1 for update`, [order.outlet_id]);
    const cooking = await q.one<{ n: number }>(`select count(*) as n from orders where outlet_id = $1 and status = 'preparing'`, [order.outlet_id]);
    if ((cooking?.n ?? 0) >= (o?.max_concurrent_preparing ?? 99)) {
      throw conflict(`Kitchen is at capacity (${cooking!.n}/${o!.max_concurrent_preparing} cooking). Mark an order ready first, or raise capacity in settings.`);
    }
  }
  if (to === "accepted" && order.slot_id) {
    const s = await q.one<{ booked_count: number; capacity: number }>(`select booked_count, capacity from pickup_slots where id = $1`, [order.slot_id]);
    if (s && s.booked_count > s.capacity) throw conflict("This slot is over capacity. Reject the order or raise the slot capacity.");
  }
  await applyTransition(q, after, actor, order, to, { cancelReason: reason });
  return { orderNumber: order.order_number, label: statusLabel(to, order.fulfilment) };
}

export async function cancelByStudent(q: Queryable, after: After, actor: Actor, orderId: string, reason: string) {
  const order = await lockOrder(q, orderId);
  if (order.student_id !== actor.id) throw notFound("Order");
  const settings = await getSettings(q);
  const can = studentCanCancel(order.status, order.placed_at, new Date(), settings.student_cancel_window_min, order.scheduled_for);
  if (!can.ok) throw conflict(can.reason);
  await applyTransition(q, after, actor, order, "cancelled", { cancelReason: reason || "Cancelled by student" });
}

export interface PickupValidation {
  orderId: string;
  orderNumber: string;
  kind: "collected" | "handed_to_partner";
  customer: string;
  items: string;
  partnerName?: string;
}

/**
 * Validate a scanned QR / typed short code at the counter. The token flips
 * active -> used in one guarded UPDATE, so a second scan can never
 * collect the same order twice, even if two staff scan at once.
 */
export async function validatePickupCode(q: Queryable, after: After, actor: Actor, raw: string, outletId?: string | null): Promise<PickupValidation> {
  if (!["merchant", "admin"].includes(actor.role)) throw forbidden("Only outlet staff can verify pickups.");
  const parsed = parsePickupInput(raw);
  if (!parsed) throw badRequest("That doesn't look like a Grabbit pickup code.");
  const tok = await q.one<{ order_id: string; status: string; used_at: Date | null }>(
    parsed.kind === "token" ? `select order_id, status, used_at from pickup_tokens where token = $1 for update` : `select order_id, status, used_at from pickup_tokens where short_code = $1 for update`,
    [parsed.value],
  );
  if (!tok) throw notFound("Pickup code");
  const order = await lockOrder(q, tok.order_id);
  // Merchants may only verify codes for their own outlets; don't reveal anything about other outlets' orders.
  if (actor.role === "merchant") {
    const staff = await q.one(`select 1 from outlet_staff where outlet_id = $1 and profile_id = $2`, [order.outlet_id, actor.id]);
    if (!staff) throw notFound("Pickup code");
  }
  if (outletId && order.outlet_id !== outletId) throw badRequest("This code belongs to a different outlet.");
  if (tok.status === "used") throw conflict(`Already handed over at ${tok.used_at ? fmtTime(tok.used_at) : "an earlier time"}. Duplicate collection blocked.`);
  if (tok.status === "revoked" || order.status === "cancelled") throw conflict("This order was cancelled. Do not hand it over.");
  if (order.status !== "ready") throw conflict(`Order ${order.order_number} isn't ready yet (currently ${statusLabel(order.status, order.fulfilment).toLowerCase()}). Mark it ready first.`);

  const student = await q.one<{ full_name: string }>(`select full_name from profiles where id = $1`, [order.student_id]);
  const items = await q.query<{ item_name: string; quantity: number }>(`select item_name, quantity from order_items where order_id = $1`, [order.id]);
  const itemsText = items.map((i) => `${i.quantity}× ${i.item_name}`).join(", ");
  const firstName = (student?.full_name ?? "Student").split(" ")[0];

  if (order.fulfilment === "pickup") {
    const used = await q.query(`update pickup_tokens set status = 'used', used_at = now(), used_by = $2 where order_id = $1 and status = 'active' returning order_id`, [order.id, actor.id]);
    if (!used.length) throw conflict("Already collected. Duplicate collection blocked.");
    await applyTransition(q, after, actor, order, "completed", { verified: "pickup_code", note: "Pickup QR verified at counter" });
    return { orderId: order.id, orderNumber: order.order_number, kind: "collected", customer: firstName, items: itemsText };
  }

  // Delivery: hand the bag to the assigned partner.
  const a = await q.one<{ id: string; status: string; partner_id: string; at_merchant_at: Date | null }>(
    `select id, status, partner_id, at_merchant_at from delivery_assignments where order_id = $1 and status in ('assigned','accepted','at_merchant') for update`,
    [order.id],
  );
  if (!a) throw conflict("No delivery partner has accepted this order yet. Assign one from Admin → Deliveries.");
  if (a.status === "assigned") throw conflict("The assigned partner hasn't accepted the job yet.");
  const used = await q.query(`update pickup_tokens set status = 'used', used_at = now(), used_by = $2 where order_id = $1 and status = 'active' returning order_id`, [order.id, actor.id]);
  if (!used.length) throw conflict("Already handed over. Duplicate handoff blocked.");
  await q.query(`update delivery_assignments set status = 'picked_up', picked_up_at = now(), at_merchant_at = coalesce(at_merchant_at, now()) where id = $1`, [a.id]);
  await q.query(`insert into delivery_status_history(assignment_id, order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,$3,'picked_up',$4,$5,'Handoff code verified at counter')`, [a.id, order.id, a.status, actor.id, actor.role]);
  await applyTransition(q, after, actor, order, "out_for_delivery", { verified: "pickup_code", note: "Handed to delivery partner" });
  const partner = await q.one<{ full_name: string }>(`select full_name from profiles where id = $1`, [a.partner_id]);
  await notify(q, after, [a.partner_id], { kind: "delivery_picked_up", title: `Picked up ${order.order_number}`, body: "Handoff confirmed by the outlet. Start the delivery.", link: `/delivery/assignments/${a.id}`, orderId: order.id });
  return { orderId: order.id, orderNumber: order.order_number, kind: "handed_to_partner", customer: firstName, items: itemsText, partnerName: partner?.full_name };
}

// ---------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------
export interface OrderDetail {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  scheduledFor: Date;
  isAsap: boolean;
  placedAt: Date;
  acceptedAt: Date | null;
  preparingAt: Date | null;
  readyAt: Date | null;
  outForDeliveryAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  cancelledByRole: string | null;
  estimatedDeliveryAt: Date | null;
  subtotal: number;
  discount: number;
  mealPassDiscount: number;
  packagingFee: number;
  serviceFee: number;
  deliveryFee: number;
  tax: number;
  coinsRedeemed: number;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  specialInstructions: string | null;
  deliveryNote: string | null;
  rating: number | null;
  review: string | null;
  promoCode: string | null;
  outlet: { id: string; slug: string; name: string; bannerUrl: string | null; brandColor: string; locationName: string | null; locationDescription: string | null; mapX: number; mapY: number };
  student: { id: string; name: string; email: string; phone: string | null };
  deliveryLocation: { id: string; name: string; mapX: number; mapY: number; zoneName: string | null } | null;
  items: { id: string; name: string; variant: string | null; quantity: number; unitPrice: number; lineTotal: number; isVeg: boolean; instructions: string | null; addons: { name: string; price: number }[] }[];
  history: { from: string | null; to: string; at: Date; role: string | null; note: string | null; actorName: string | null }[];
  assignment: { id: string; status: string; partnerId: string; partnerName: string; partnerPhone: string | null; vehicle: string; earnings: number; distanceM: number; simProgress: number; acceptedAt: Date | null; pickedUpAt: Date | null; deliveredAt: Date | null; history: { to: string; at: Date; note: string | null; role: string | null }[] } | null;
  refunds: { id: string; amount: number; status: string; reason: string; createdAt: Date; note: string | null }[];
  payments: { method: string; status: string; amount: number; reference: string; provider: string; createdAt: Date }[];
}

export async function loadOrderDetail(q: Queryable, orderId: string): Promise<OrderDetail | null> {
  const o = await q.one<Record<string, unknown>>(
    `select o.*, ot.slug as outlet_slug, ot.name as outlet_name, ot.banner_url, ot.brand_color, pl.name as pickup_name, pl.description as pickup_desc, pl.map_x as pickup_x, pl.map_y as pickup_y,
            p.full_name as student_name, p.email as student_email, p.phone as student_phone,
            dl.name as drop_name, dl.map_x as drop_x, dl.map_y as drop_y, z.name as zone_name, pr.code as promo_code
       from orders o join outlets ot on ot.id = o.outlet_id
       left join campus_locations pl on pl.id = ot.location_id
       join profiles p on p.id = o.student_id
       left join campus_locations dl on dl.id = o.delivery_location_id
       left join delivery_zones z on z.id = o.delivery_zone_id
       left join promotions pr on pr.id = o.promotion_id
      where o.id = $1`,
    [orderId],
  );
  if (!o) return null;
  const [items, addons, history, assignment, refunds, payments] = await Promise.all([
    q.query<{ id: string; item_name: string; variant_name: string | null; quantity: number; unit_price: number; line_total: number; is_veg: boolean; instructions: string | null }>(`select * from order_items where order_id = $1`, [orderId]),
    q.query<{ order_item_id: string; name: string; price: number }>(`select a.order_item_id, a.name, a.price from order_item_addons a join order_items i on i.id = a.order_item_id where i.order_id = $1`, [orderId]),
    q.query<{ from_status: string | null; to_status: string; created_at: Date; actor_role: string | null; note: string | null; actor_name: string | null }>(
      `select h.from_status, h.to_status, h.created_at, h.actor_role, h.note, p.full_name as actor_name from order_status_history h left join profiles p on p.id = h.actor_id where h.order_id = $1 order by h.created_at`,
      [orderId],
    ),
    q.one<{ id: string; status: string; partner_id: string; full_name: string; phone: string | null; vehicle_type: string; earnings: number; distance_m: number; sim_progress: number; accepted_at: Date | null; picked_up_at: Date | null; delivered_at: Date | null }>(
      `select a.id, a.status, a.partner_id, p.full_name, p.phone, dp.vehicle_type, a.earnings, a.distance_m, a.sim_progress, a.accepted_at, a.picked_up_at, a.delivered_at
         from delivery_assignments a join profiles p on p.id = a.partner_id join delivery_partners dp on dp.id = a.partner_id
        where a.order_id = $1 order by (a.status in ('declined','cancelled','failed')), a.created_at desc limit 1`,
      [orderId],
    ),
    q.query<{ id: string; amount: number; status: string; reason: string; created_at: Date; note: string | null }>(`select id, amount, status, reason, created_at, note from refunds where order_id = $1 order by created_at`, [orderId]),
    q.query<{ method: string; status: string; amount: number; reference: string; provider: string; created_at: Date }>(`select method, status, amount, reference, provider, created_at from payments where order_id = $1 order by created_at`, [orderId]),
  ]);
  const aHistory = assignment
    ? await q.query<{ to_status: string; created_at: Date; note: string | null; actor_role: string | null }>(`select to_status, created_at, note, actor_role from delivery_status_history where assignment_id = $1 order by created_at`, [assignment.id])
    : [];
  return {
    id: o.id as string, orderNumber: o.order_number as string, status: o.status as OrderStatus, fulfilment: o.fulfilment as Fulfilment, scheduledFor: o.scheduled_for as Date,
    isAsap: o.is_asap as boolean, placedAt: o.placed_at as Date, acceptedAt: o.accepted_at as Date | null, preparingAt: o.preparing_at as Date | null, readyAt: o.ready_at as Date | null,
    outForDeliveryAt: o.out_for_delivery_at as Date | null, completedAt: o.completed_at as Date | null, cancelledAt: o.cancelled_at as Date | null,
    cancelReason: o.cancel_reason as string | null, cancelledByRole: o.cancelled_by_role as string | null, estimatedDeliveryAt: o.estimated_delivery_at as Date | null,
    subtotal: o.subtotal as number, discount: o.discount as number, mealPassDiscount: o.meal_pass_discount as number, packagingFee: o.packaging_fee as number,
    serviceFee: o.service_fee as number, deliveryFee: o.delivery_fee as number, tax: o.tax as number, coinsRedeemed: o.coins_redeemed as number, total: o.total as number,
    paymentMethod: o.payment_method as string, paymentStatus: o.payment_status as string, specialInstructions: o.special_instructions as string | null,
    deliveryNote: o.delivery_note as string | null, rating: o.rating as number | null, review: o.review as string | null, promoCode: o.promo_code as string | null,
    outlet: { id: o.outlet_id as string, slug: o.outlet_slug as string, name: o.outlet_name as string, bannerUrl: o.banner_url as string | null, brandColor: o.brand_color as string, locationName: o.pickup_name as string | null, locationDescription: o.pickup_desc as string | null, mapX: (o.pickup_x as number) ?? 50, mapY: (o.pickup_y as number) ?? 50 },
    student: { id: o.student_id as string, name: o.student_name as string, email: o.student_email as string, phone: o.student_phone as string | null },
    deliveryLocation: o.delivery_location_id ? { id: o.delivery_location_id as string, name: o.drop_name as string, mapX: o.drop_x as number, mapY: o.drop_y as number, zoneName: o.zone_name as string | null } : null,
    items: items.map((i) => ({ id: i.id, name: i.item_name, variant: i.variant_name, quantity: i.quantity, unitPrice: i.unit_price, lineTotal: i.line_total, isVeg: i.is_veg, instructions: i.instructions, addons: addons.filter((a) => a.order_item_id === i.id).map((a) => ({ name: a.name, price: a.price })) })),
    history: history.map((h) => ({ from: h.from_status, to: h.to_status, at: h.created_at, role: h.actor_role, note: h.note, actorName: h.actor_name })),
    assignment: assignment
      ? { id: assignment.id, status: assignment.status, partnerId: assignment.partner_id, partnerName: assignment.full_name, partnerPhone: assignment.phone, vehicle: assignment.vehicle_type, earnings: assignment.earnings, distanceM: assignment.distance_m, simProgress: assignment.sim_progress, acceptedAt: assignment.accepted_at, pickedUpAt: assignment.picked_up_at, deliveredAt: assignment.delivered_at, history: aHistory.map((h) => ({ to: h.to_status, at: h.created_at, note: h.note, role: h.actor_role })) }
      : null,
    refunds: refunds.map((r) => ({ id: r.id, amount: r.amount, status: r.status, reason: r.reason, createdAt: r.created_at, note: r.note })),
    payments: payments.map((p) => ({ method: p.method, status: p.status, amount: p.amount, reference: p.reference, provider: p.provider, createdAt: p.created_at })),
  };
}

export interface StudentOrderView extends OrderDetail {
  qrSvg: string | null;
  shortCode: string | null;
  tokenStatus: string | null;
  deliveryOtp: string | null;
  canCancel: { ok: boolean; reason?: string };
  cancelWindowMin: number;
  /** Outlet hasn't accepted and the slot time has arrived: the student may cancel any time. */
  stuckUnaccepted: boolean;
  /** Still with the kitchen after its slot time. */
  runningLate: boolean;
}

/** A student's own order, with the secrets only they may see (QR token, delivery OTP). */
export async function studentOrder(q: Queryable, actor: Actor, orderId: string): Promise<StudentOrderView | null> {
  const owner = await q.one<{ student_id: string }>(`select student_id from orders where id = $1`, [orderId]);
  if (!owner || owner.student_id !== actor.id) return null;
  const d = await loadOrderDetail(q, orderId);
  if (!d) return null;
  const settings = await getSettings(q);
  let qrSvg: string | null = null, shortCode: string | null = null, tokenStatus: string | null = null, deliveryOtp: string | null = null;
  if (d.fulfilment === "pickup") {
    const t = await q.one<{ token: string; short_code: string; status: string }>(`select token, short_code, status from pickup_tokens where order_id = $1`, [orderId]);
    if (t) {
      tokenStatus = t.status;
      if (t.status === "active") {
        shortCode = t.short_code;
        qrSvg = await QRCode.toString(qrPayload(t.token), { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#17181C", light: "#FFFFFF" } });
      }
    }
  } else if (d.status !== "cancelled") {
    const t = await q.one<{ code: string; verified_at: Date | null }>(`select code, verified_at from delivery_tokens where order_id = $1`, [orderId]);
    if (t && !t.verified_at) deliveryOtp = t.code;
  }
  const now = new Date();
  const c = studentCanCancel(d.status, d.placedAt, now, settings.student_cancel_window_min, d.scheduledFor);
  return {
    ...d, qrSvg, shortCode, tokenStatus, deliveryOtp,
    canCancel: c.ok ? { ok: true } : { ok: false, reason: c.reason },
    cancelWindowMin: settings.student_cancel_window_min,
    stuckUnaccepted: unacceptedPastSlot(d.status, d.scheduledFor, now),
    runningLate: isRunningLate(d.status, d.scheduledFor, now),
  };
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  scheduledFor: Date;
  placedAt: Date;
  total: number;
  outletName: string;
  outletSlug: string;
  bannerUrl: string | null;
  items: string;
  itemCount: number;
  rating: number | null;
}

export async function studentOrders(q: Queryable, studentId: string, limit = 50): Promise<OrderListItem[]> {
  const rows = await q.query<{ id: string; order_number: string; status: OrderStatus; fulfilment: Fulfilment; scheduled_for: Date; placed_at: Date; total: number; name: string; slug: string; banner_url: string | null; items: string; item_count: number; rating: number | null }>(
    `select o.id, o.order_number, o.status, o.fulfilment, o.scheduled_for, o.placed_at, o.total, ot.name, ot.slug, ot.banner_url, o.rating,
            (select string_agg(oi.quantity || '× ' || oi.item_name, ', ') from order_items oi where oi.order_id = o.id) as items,
            (select sum(oi.quantity) from order_items oi where oi.order_id = o.id) as item_count
       from orders o join outlets ot on ot.id = o.outlet_id
      where o.student_id = $1 order by o.placed_at desc limit $2`,
    [studentId, limit],
  );
  return rows.map((r) => ({ id: r.id, orderNumber: r.order_number, status: r.status, fulfilment: r.fulfilment, scheduledFor: r.scheduled_for, placedAt: r.placed_at, total: r.total, outletName: r.name, outletSlug: r.slug, bannerUrl: r.banner_url, items: r.items, itemCount: r.item_count, rating: r.rating }));
}

export async function activeStudentOrders(q: Queryable, studentId: string) {
  return (await studentOrders(q, studentId, 10)).filter((o) => ACTIVE_STATUSES.includes(o.status));
}

export async function rateOrder(q: Queryable, after: After, actor: Actor, orderId: string, rating: number, review: string | null) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw badRequest("Rating must be 1–5 stars.");
  const r = await q.query(`update orders set rating = $3, review = $4 where id = $1 and student_id = $2 and status = 'completed' returning outlet_id`, [orderId, actor.id, rating, review?.trim().slice(0, 300) || null]);
  if (!r.length) throw badRequest("You can rate completed orders only.");
  signal(after, "order.changed", { userIds: [actor.id] });
}

export async function requestRefund(q: Queryable, after: After, actor: Actor, orderId: string, reason: string) {
  const o = await lockOrder(q, orderId);
  if (o.student_id !== actor.id) throw notFound("Order");
  if (o.status !== "completed" || o.payment_status !== "paid") throw badRequest("Refunds can be requested for paid, completed orders.");
  if (!reason.trim()) throw badRequest("Tell us what went wrong.");
  const open = await q.one(`select 1 from refunds where order_id = $1 and status in ('requested','approved')`, [orderId]);
  if (open) throw conflict("A refund request is already open for this order.");
  await q.query(`insert into refunds(order_id, amount, reason, status, requested_by) values ($1, $2, $3, 'requested', $4)`, [orderId, o.total, reason.trim().slice(0, 300), actor.id]);
  await q.query(`update orders set payment_status = 'refund_requested' where id = $1`, [orderId]);
  await notify(q, after, await adminIds(q), { kind: "refund_requested", title: `Refund requested on ${o.order_number}`, body: reason.trim().slice(0, 120), link: `/admin/orders?q=${o.order_number}`, orderId });
}

export async function createSupportTicket(q: Queryable, after: After, actor: Actor, input: { orderId?: string | null; subject: string; message: string }) {
  if (!input.subject.trim() || !input.message.trim()) throw badRequest("Add a subject and a message.");
  if (input.orderId) {
    const own = await q.one(`select 1 from orders where id = $1 and student_id = $2`, [input.orderId, actor.id]);
    if (!own) throw notFound("Order");
  }
  await q.query(`insert into support_tickets(user_id, order_id, subject, message) values ($1, $2, $3, $4)`, [actor.id, input.orderId ?? null, input.subject.trim().slice(0, 120), input.message.trim().slice(0, 1000)]);
  await notify(q, after, await adminIds(q), { kind: "support", title: `Support: ${input.subject.trim().slice(0, 60)}`, body: `${actor.fullName} needs help`, link: "/admin/orders" });
}
