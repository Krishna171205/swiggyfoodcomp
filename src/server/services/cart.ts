import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { badRequest, conflict, notFound } from "../errors";
import { lineTotal, unitPrice } from "@/lib/pricing";
import { round2 } from "@/lib/money";

export interface CartLine {
  id: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  isVeg: boolean;
  variant: { id: string; name: string; price: number } | null;
  addons: { id: string; name: string; price: number }[];
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  instructions: string | null;
  available: boolean;
  prepMinutes: number;
}

export interface CartView {
  outlet: { id: string; slug: string; name: string; campusId: string; minOrderValue: number; packagingFee: number; acceptsCash: boolean; supportsPickup: boolean; supportsDelivery: boolean; accepting: boolean; bannerUrl: string | null };
  lines: CartLine[];
  subtotal: number;
  itemCount: number;
  maxPrepMinutes: number;
  issues: string[];
}

export async function getCart(q: Queryable, userId: string): Promise<CartView | null> {
  const cart = await q.one<{ outlet_id: string }>(`select outlet_id from carts where user_id = $1`, [userId]);
  if (!cart) return null;
  const outlet = await q.one<{ id: string; slug: string; name: string; campus_id: string; min_order_value: number; packaging_fee: number; accepts_cash: boolean; supports_pickup: boolean; supports_delivery: boolean; accepting: boolean; banner_url: string | null }>(
    `select id, slug, name, campus_id, min_order_value, packaging_fee, accepts_cash, supports_pickup, supports_delivery, banner_url,
            (status = 'active' and is_accepting_orders and (closed_until is null or closed_until < now())) as accepting
       from outlets where id = $1`,
    [cart.outlet_id],
  );
  if (!outlet) return null;
  const rows = await q.query<{
    id: string; menu_item_id: string; variant_id: string | null; addon_ids: string[]; quantity: number; instructions: string | null; name: string; image_url: string | null;
    is_veg: boolean; price: number; prep_minutes: number; ok: boolean; v_name: string | null; v_price: number | null;
  }>(
    `select c.id, c.menu_item_id, c.variant_id, c.addon_ids, c.quantity, c.instructions, i.name, i.image_url, i.is_veg, i.price, i.prep_minutes,
            (i.is_available and i.archived_at is null and (i.sold_out_until is null or i.sold_out_until < now())
              and (i.category_id is null or exists (select 1 from menu_categories mc where mc.id = i.category_id and mc.is_active))) as ok,
            v.name as v_name, v.price as v_price
       from cart_items c join menu_items i on i.id = c.menu_item_id
       left join menu_item_variants v on v.id = c.variant_id
      where c.user_id = $1 order by c.created_at`,
    [userId],
  );
  const addonIds = [...new Set(rows.flatMap((r) => r.addon_ids))];
  const addons = addonIds.length
    ? await q.query<{ id: string; name: string; price: number; is_available: boolean }>(`select id, name, price, is_available from menu_item_addons where id = any($1::uuid[])`, [addonIds])
    : [];
  const addonMap = new Map(addons.map((a) => [a.id, a]));
  const issues: string[] = [];
  const lines: CartLine[] = rows.map((r) => {
    const adds = r.addon_ids.map((id) => addonMap.get(id)).filter((a): a is NonNullable<typeof a> => Boolean(a));
    const addonsOk = adds.every((a) => a.is_available) && adds.length === r.addon_ids.length;
    const unit = unitPrice(r.price, r.v_price, adds.map((a) => a.price));
    const available = r.ok && addonsOk;
    if (!available) issues.push(`${r.name} is unavailable right now — remove it to continue.`);
    return {
      id: r.id, menuItemId: r.menu_item_id, name: r.name, imageUrl: r.image_url, isVeg: r.is_veg,
      variant: r.variant_id ? { id: r.variant_id, name: r.v_name!, price: r.v_price! } : null,
      addons: adds.map((a) => ({ id: a.id, name: a.name, price: a.price })), quantity: r.quantity, unitPrice: unit, lineTotal: lineTotal(unit, r.quantity),
      instructions: r.instructions, available, prepMinutes: r.prep_minutes,
    };
  });
  if (!outlet.accepting) issues.push(`${outlet.name} isn't taking orders right now.`);
  const subtotal = round2(lines.filter((l) => l.available).reduce((a, l) => a + l.lineTotal, 0));
  if (subtotal > 0 && subtotal < outlet.min_order_value) issues.push(`${outlet.name} has a minimum order of ₹${outlet.min_order_value}.`);
  return {
    outlet: { id: outlet.id, slug: outlet.slug, name: outlet.name, campusId: outlet.campus_id, minOrderValue: outlet.min_order_value, packagingFee: outlet.packaging_fee, acceptsCash: outlet.accepts_cash, supportsPickup: outlet.supports_pickup, supportsDelivery: outlet.supports_delivery, accepting: outlet.accepting, bannerUrl: outlet.banner_url },
    lines,
    subtotal,
    itemCount: lines.reduce((a, l) => a + l.quantity, 0),
    maxPrepMinutes: lines.length ? Math.max(...lines.map((l) => l.prepMinutes)) : 0,
    issues,
  };
}

export async function cartSummary(q: Queryable, userId: string): Promise<{ count: number; outletName: string | null }> {
  const r = await q.one<{ n: number; name: string | null }>(
    `select coalesce(sum(c.quantity), 0) as n, (select o.name from carts k join outlets o on o.id = k.outlet_id where k.user_id = $1) as name
       from cart_items c where c.user_id = $1`,
    [userId],
  );
  return { count: r?.n ?? 0, outletName: r?.name ?? null };
}

export interface AddToCartInput {
  menuItemId: string;
  variantId?: string | null;
  addonIds?: string[];
  quantity: number;
  instructions?: string | null;
  replaceCart?: boolean;
}

export async function addToCart(q: Queryable, actor: Actor, input: AddToCartInput) {
  if (actor.role !== "student") throw badRequest("Only student accounts can order. Sign in with a student account.");
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 20) throw badRequest("Quantity must be between 1 and 20.");
  const item = await q.one<{ id: string; outlet_id: string; name: string; available: boolean; outlet_ok: boolean; outlet_name: string }>(
    `select i.id, i.outlet_id, i.name, o.name as outlet_name,
            (i.is_available and i.archived_at is null and (i.sold_out_until is null or i.sold_out_until < now())
              and (i.category_id is null or exists (select 1 from menu_categories mc where mc.id = i.category_id and mc.is_active))) as available,
            (o.status = 'active' and o.is_accepting_orders and (o.closed_until is null or o.closed_until < now())) as outlet_ok
       from menu_items i join outlets o on o.id = i.outlet_id where i.id = $1`,
    [input.menuItemId],
  );
  if (!item) throw notFound("Menu item");
  if (!item.available) throw badRequest(`${item.name} is sold out right now.`);
  if (!item.outlet_ok) throw badRequest(`${item.outlet_name} isn't taking orders right now.`);

  // Variant: must belong to the item; items with variants need one (default if omitted).
  const variants = await q.query<{ id: string; is_default: boolean }>(`select id, is_default from menu_item_variants where item_id = $1 order by sort_order`, [item.id]);
  let variantId: string | null = null;
  if (variants.length) {
    variantId = input.variantId ?? variants.find((v) => v.is_default)?.id ?? variants[0].id;
    if (!variants.some((v) => v.id === variantId)) throw badRequest("Please choose a valid size/option.");
  } else if (input.variantId) throw badRequest("This item has no size options.");

  const addonIds = [...new Set(input.addonIds ?? [])].sort();
  if (addonIds.length) {
    const ok = await q.query<{ id: string }>(`select id from menu_item_addons where item_id = $1 and is_available and id = any($2::uuid[])`, [item.id, addonIds]);
    if (ok.length !== addonIds.length) throw badRequest("One of the add-ons is unavailable.");
  }
  const instructions = input.instructions?.trim().slice(0, 200) || null;

  const cart = await q.one<{ outlet_id: string; name: string }>(`select c.outlet_id, o.name from carts c join outlets o on o.id = c.outlet_id where c.user_id = $1 for update of c`, [actor.id]);
  if (cart && cart.outlet_id !== item.outlet_id) {
    const hasItems = await q.one(`select 1 from cart_items where user_id = $1 limit 1`, [actor.id]);
    if (hasItems && !input.replaceCart) {
      throw conflict(`Your cart has items from ${cart.name}. Orders are one outlet at a time.`, { reason: "different_outlet", currentOutlet: cart.name, newOutlet: item.outlet_name });
    }
    await q.query(`delete from cart_items where user_id = $1`, [actor.id]);
  }
  await q.query(`insert into carts(user_id, outlet_id, updated_at) values ($1, $2, now()) on conflict (user_id) do update set outlet_id = excluded.outlet_id, updated_at = now()`, [actor.id, item.outlet_id]);

  // Merge with an identical line.
  const same = await q.one<{ id: string; quantity: number }>(
    `select id, quantity from cart_items where user_id = $1 and menu_item_id = $2 and variant_id is not distinct from $3
        and addon_ids = $4::uuid[] and instructions is not distinct from $5`,
    [actor.id, item.id, variantId, addonIds, instructions],
  );
  if (same) {
    await q.query(`update cart_items set quantity = least(quantity + $2, 20) where id = $1`, [same.id, input.quantity]);
  } else {
    await q.query(`insert into cart_items(user_id, menu_item_id, variant_id, addon_ids, quantity, instructions) values ($1, $2, $3, $4::uuid[], $5, $6)`, [actor.id, item.id, variantId, addonIds, input.quantity, instructions]);
  }
  return { itemName: item.name, outletName: item.outlet_name };
}

export async function setLineQuantity(q: Queryable, actor: Actor, lineId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) throw badRequest("Quantity must be between 0 and 20.");
  if (quantity === 0) {
    await q.query(`delete from cart_items where id = $1 and user_id = $2`, [lineId, actor.id]);
  } else {
    const r = await q.query(`update cart_items set quantity = $3 where id = $1 and user_id = $2 returning id`, [lineId, actor.id, quantity]);
    if (!r.length) throw notFound("Cart item");
  }
  const left = await q.one(`select 1 from cart_items where user_id = $1 limit 1`, [actor.id]);
  if (!left) await q.query(`delete from carts where user_id = $1`, [actor.id]);
}

/** Change quantity of the first cart line for an item (used by +/- on menu cards). */
export async function adjustItemQuantity(q: Queryable, actor: Actor, menuItemId: string, delta: number) {
  const line = await q.one<{ id: string; quantity: number }>(`select id, quantity from cart_items where user_id = $1 and menu_item_id = $2 order by created_at desc limit 1`, [actor.id, menuItemId]);
  if (!line) {
    if (delta > 0) return addToCart(q, actor, { menuItemId, quantity: delta });
    return null;
  }
  await setLineQuantity(q, actor, line.id, Math.max(0, Math.min(20, line.quantity + delta)));
  return null;
}

export async function clearCart(q: Queryable, actor: Actor) {
  await q.query(`delete from cart_items where user_id = $1`, [actor.id]);
  await q.query(`delete from carts where user_id = $1`, [actor.id]);
}

/** menu_item_id -> quantity in the user's cart, for rendering +/- steppers. */
export async function cartQuantities(q: Queryable, userId: string): Promise<Record<string, number>> {
  const rows = await q.query<{ menu_item_id: string; n: number }>(`select menu_item_id, sum(quantity) as n from cart_items where user_id = $1 group by 1`, [userId]);
  return Object.fromEntries(rows.map((r) => [r.menu_item_id, r.n]));
}
