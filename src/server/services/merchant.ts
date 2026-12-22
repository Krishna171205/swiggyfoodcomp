import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { audit, signal } from "./platform";
import { assertOutletStaff } from "./slots";
import { merchantTransition } from "./orders";
import type { After } from "./tx";
import { queueRisk, prepStartBy, suggestBatches, type QueueRisk, type Batch } from "@/lib/kitchen";
import { istParts, istDate } from "@/lib/time";
import { FOOD_CATEGORY_IDS, ITEM_TAGS, type Fulfilment, type OrderStatus } from "@/lib/constants";

export interface MerchantOutlet {
  id: string;
  slug: string;
  name: string;
  status: string;
  isAcceptingOrders: boolean;
  closedUntil: Date | null;
  bannerUrl: string | null;
  brandColor: string;
}

export interface MerchantContext {
  outlets: MerchantOutlet[];
  application: { id: string; business_name: string; status: string; rejection_reason: string | null; created_at: Date } | null;
}

export async function merchantContext(q: Queryable, actor: Actor): Promise<MerchantContext> {
  const outlets = await q.query<{ id: string; slug: string; name: string; status: string; is_accepting_orders: boolean; closed_until: Date | null; banner_url: string | null; brand_color: string }>(
    actor.role === "admin"
      ? `select id, slug, name, status, is_accepting_orders, closed_until, banner_url, brand_color from outlets order by name`
      : `select o.id, o.slug, o.name, o.status, o.is_accepting_orders, o.closed_until, o.banner_url, o.brand_color from outlets o join outlet_staff s on s.outlet_id = o.id where s.profile_id = $1 order by o.name`,
    actor.role === "admin" ? [] : [actor.id],
  );
  const application = await q.one<{ id: string; business_name: string; status: string; rejection_reason: string | null; created_at: Date }>(
    `select id, business_name, status, rejection_reason, created_at from merchants where owner_id = $1 order by created_at desc limit 1`,
    [actor.id],
  );
  return {
    outlets: outlets.map((o) => ({ id: o.id, slug: o.slug, name: o.name, status: o.status, isAcceptingOrders: o.is_accepting_orders, closedUntil: o.closed_until, bannerUrl: o.banner_url, brandColor: o.brand_color })),
    application,
  };
}

// ---------------------------------------------------------------------
// Order board
// ---------------------------------------------------------------------
export interface BoardOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  scheduledFor: Date;
  placedAt: Date;
  acceptedAt: Date | null;
  preparingAt: Date | null;
  readyAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  customer: string;
  total: number;
  foodValue: number;
  paymentMethod: string;
  paymentStatus: string;
  instructions: string | null;
  dropName: string | null;
  prepMinutes: number;
  items: { name: string; variant: string | null; quantity: number; addons: string[]; instructions: string | null; isVeg: boolean }[];
  delivery: { status: string; partnerName: string } | null;
  risk: QueueRisk;
  prepStartBy: Date;
}

export async function boardOrders(q: Queryable, outletId: string, opts: { statuses?: OrderStatus[]; since?: Date; ids?: string[] } = {}): Promise<BoardOrder[]> {
  const params: unknown[] = [outletId];
  const conds = ["o.outlet_id = $1"];
  if (opts.statuses) {
    params.push(opts.statuses);
    conds.push(`o.status = any($${params.length}::text[])`);
  }
  if (opts.since) {
    params.push(opts.since);
    conds.push(`o.placed_at >= $${params.length}`);
  }
  if (opts.ids) {
    params.push(opts.ids);
    conds.push(`o.id = any($${params.length}::uuid[])`);
  }
  const rows = await q.query<Record<string, unknown>>(
    `select o.id, o.order_number, o.status, o.fulfilment, o.scheduled_for, o.placed_at, o.accepted_at, o.preparing_at, o.ready_at, o.completed_at, o.cancelled_at,
            o.cancel_reason, o.total, o.subtotal - o.discount - o.meal_pass_discount as food_value, o.payment_method, o.payment_status, o.special_instructions,
            split_part(p.full_name, ' ', 1) || ' ' || left(split_part(p.full_name, ' ', 2), 1) || '.' as customer, dl.name as drop_name,
            coalesce((select max(i.prep_minutes) from order_items oi join menu_items i on i.id = oi.menu_item_id where oi.order_id = o.id), 10) as prep_minutes,
            (select a.status from delivery_assignments a where a.order_id = o.id and a.status not in ('declined','cancelled') order by a.created_at desc limit 1) as d_status,
            (select pr.full_name from delivery_assignments a join profiles pr on pr.id = a.partner_id where a.order_id = o.id and a.status not in ('declined','cancelled') order by a.created_at desc limit 1) as d_partner
       from orders o join profiles p on p.id = o.student_id left join campus_locations dl on dl.id = o.delivery_location_id
      where ${conds.join(" and ")}
      order by case when o.status in ('completed','cancelled') then 1 else 0 end, o.scheduled_for asc, o.placed_at asc
      limit 200`,
    params,
  );
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id as string);
  const [items, addons] = await Promise.all([
    q.query<{ id: string; order_id: string; item_name: string; variant_name: string | null; quantity: number; instructions: string | null; is_veg: boolean }>(`select id, order_id, item_name, variant_name, quantity, instructions, is_veg from order_items where order_id = any($1::uuid[])`, [ids]),
    q.query<{ order_item_id: string; name: string }>(`select a.order_item_id, a.name from order_item_addons a join order_items i on i.id = a.order_item_id where i.order_id = any($1::uuid[])`, [ids]),
  ]);
  const now = new Date();
  return rows.map((r) => {
    const scheduledFor = r.scheduled_for as Date;
    const prep = r.prep_minutes as number;
    return {
      id: r.id as string, orderNumber: r.order_number as string, status: r.status as OrderStatus, fulfilment: r.fulfilment as Fulfilment, scheduledFor,
      placedAt: r.placed_at as Date, acceptedAt: r.accepted_at as Date | null, preparingAt: r.preparing_at as Date | null, readyAt: r.ready_at as Date | null,
      completedAt: r.completed_at as Date | null, cancelledAt: r.cancelled_at as Date | null, cancelReason: r.cancel_reason as string | null,
      customer: r.customer as string, total: r.total as number, foodValue: r.food_value as number, paymentMethod: r.payment_method as string, paymentStatus: r.payment_status as string,
      instructions: r.special_instructions as string | null, dropName: r.drop_name as string | null, prepMinutes: prep,
      items: items.filter((i) => i.order_id === r.id).map((i) => ({ name: i.item_name, variant: i.variant_name, quantity: i.quantity, instructions: i.instructions, isVeg: i.is_veg, addons: addons.filter((a) => a.order_item_id === i.id).map((a) => a.name) })),
      delivery: r.d_status ? { status: r.d_status as string, partnerName: r.d_partner as string } : null,
      risk: queueRisk({ status: r.status as string, scheduledFor, prepMinutes: prep }, now),
      prepStartBy: prepStartBy({ scheduledFor, prepMinutes: prep }),
    };
  });
}

export async function boardCounts(q: Queryable, outletId: string) {
  const since = startOfToday();
  const r = await q.one<Record<string, number>>(
    `select count(*) filter (where status = 'placed') as placed, count(*) filter (where status = 'accepted') as accepted,
            count(*) filter (where status = 'preparing') as preparing, count(*) filter (where status = 'ready') as ready,
            count(*) filter (where status in ('completed','out_for_delivery') and placed_at >= $2) as completed,
            count(*) filter (where status = 'cancelled' and placed_at >= $2) as cancelled
       from orders where outlet_id = $1`,
    [outletId, since],
  );
  return r!;
}

export function startOfToday(now = new Date()) {
  const p = istParts(now);
  return istDate(p.year, p.month, p.day);
}

// ---------------------------------------------------------------------
// Prep queue + Batch Kitchen
// ---------------------------------------------------------------------
export async function prepQueue(q: Queryable, outletId: string) {
  const o = await q.one<{ max_concurrent_preparing: number; batch_kitchen_enabled: boolean; batch_window_minutes: number; avg_prep_minutes: number }>(
    `select max_concurrent_preparing, batch_kitchen_enabled, batch_window_minutes, avg_prep_minutes from outlets where id = $1`,
    [outletId],
  );
  if (!o) throw notFound("Outlet");
  const orders = await boardOrders(q, outletId, { statuses: ["placed", "accepted", "preparing", "ready"] });
  orders.sort((a, b) => a.prepStartBy.getTime() - b.prepStartBy.getTime());
  const preparing = orders.filter((x) => x.status === "preparing").length;
  const capacityLeft = Math.max(0, o.max_concurrent_preparing - preparing);
  let batches: Batch[] = [];
  if (o.batch_kitchen_enabled) {
    const candidates = orders
      .filter((x) => x.status === "accepted")
      .map((x) => ({ id: x.id, orderNumber: x.orderNumber, scheduledFor: x.scheduledFor, items: x.items.map((i) => ({ key: `${i.name}|${i.variant ?? ""}`, name: i.variant ? `${i.name} (${i.variant})` : i.name, quantity: i.quantity })) }));
    batches = suggestBatches(candidates, o.batch_window_minutes, Math.max(2, capacityLeft));
  }
  return {
    orders,
    preparing,
    maxConcurrent: o.max_concurrent_preparing,
    capacityLeft,
    batchEnabled: o.batch_kitchen_enabled,
    batchWindow: o.batch_window_minutes,
    batches,
    atRisk: orders.filter((x) => x.risk === "at_risk" || x.risk === "late").length,
    awaitingAcceptance: orders.filter((x) => x.status === "placed").length,
  };
}

/** Start cooking every order in a suggested batch. Each order still moves (and is receipted) on its own. */
export async function startBatch(q: Queryable, after: After, actor: Actor, outletId: string, orderIds: string[]) {
  await assertOutletStaff(q, actor, outletId);
  if (orderIds.length < 2) throw badRequest("A batch needs at least two orders.");
  let started = 0;
  for (const id of orderIds) {
    const o = await q.one<{ outlet_id: string; status: string }>(`select outlet_id, status from orders where id = $1`, [id]);
    if (!o || o.outlet_id !== outletId) throw forbidden("Batch contains an order from another outlet.");
    if (o.status !== "accepted") continue;
    await merchantTransition(q, after, actor, id, "preparing");
    started++;
  }
  if (!started) throw conflict("None of these orders are waiting to start.");
  return started;
}

// ---------------------------------------------------------------------
// Menu management
// ---------------------------------------------------------------------
export async function merchantMenu(q: Queryable, outletId: string) {
  const [cats, items, variants, addons] = await Promise.all([
    q.query<{ id: string; name: string; sort_order: number; is_active: boolean }>(`select id, name, sort_order, is_active from menu_categories where outlet_id = $1 order by sort_order, name`, [outletId]),
    q.query<{ id: string; category_id: string | null; name: string; description: string | null; price: number; image_url: string | null; is_veg: boolean; food_category: string; tags: string[]; prep_minutes: number; is_available: boolean; sold_out_until: Date | null; archived_at: Date | null; sort_order: number }>(
      `select id, category_id, name, description, price, image_url, is_veg, food_category, tags, prep_minutes, is_available, sold_out_until, archived_at, sort_order from menu_items where outlet_id = $1 order by sort_order, name`,
      [outletId],
    ),
    q.query<{ id: string; item_id: string; name: string; price: number; is_default: boolean }>(`select v.id, v.item_id, v.name, v.price, v.is_default from menu_item_variants v join menu_items i on i.id = v.item_id where i.outlet_id = $1 order by v.sort_order`, [outletId]),
    q.query<{ id: string; item_id: string; name: string; price: number; is_veg: boolean; is_available: boolean }>(`select a.id, a.item_id, a.name, a.price, a.is_veg, a.is_available from menu_item_addons a join menu_items i on i.id = a.item_id where i.outlet_id = $1 order by a.sort_order`, [outletId]),
  ]);
  const now = new Date();
  return {
    categories: cats.map((c) => ({ id: c.id, name: c.name, isActive: c.is_active, sortOrder: c.sort_order })),
    items: items.map((i) => ({
      id: i.id, categoryId: i.category_id, name: i.name, description: i.description, price: i.price, imageUrl: i.image_url, isVeg: i.is_veg, foodCategory: i.food_category,
      tags: i.tags, prepMinutes: i.prep_minutes, isAvailable: i.is_available, soldOut: Boolean(i.sold_out_until && i.sold_out_until > now), archived: Boolean(i.archived_at),
      variants: variants.filter((v) => v.item_id === i.id).map((v) => ({ id: v.id, name: v.name, price: v.price, isDefault: v.is_default })),
      addons: addons.filter((a) => a.item_id === i.id).map((a) => ({ id: a.id, name: a.name, price: a.price, isVeg: a.is_veg })),
    })),
  };
}

export type MenuState = Awaited<ReturnType<typeof merchantMenu>>;

async function itemOutlet(q: Queryable, itemId: string) {
  const r = await q.one<{ outlet_id: string; name: string }>(`select outlet_id, name from menu_items where id = $1`, [itemId]);
  if (!r) throw notFound("Menu item");
  return r;
}

export async function upsertCategory(q: Queryable, actor: Actor, outletId: string, input: { id?: string; name: string; isActive?: boolean }) {
  await assertOutletStaff(q, actor, outletId);
  const name = input.name.trim();
  if (!name || name.length > 40) throw badRequest("Category name must be 1–40 characters.");
  try {
    if (input.id) {
      const r = await q.query(`update menu_categories set name = $3, is_active = coalesce($4, is_active) where id = $1 and outlet_id = $2 returning id`, [input.id, outletId, name, input.isActive ?? null]);
      if (!r.length) throw notFound("Category");
      return input.id;
    }
    const r = await q.one<{ id: string }>(`insert into menu_categories(outlet_id, name, sort_order) values ($1, $2, (select coalesce(max(sort_order), 0) + 1 from menu_categories where outlet_id = $1)) returning id`, [outletId, name]);
    return r!.id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict("A category with that name already exists.");
    throw e;
  }
}

export async function deleteCategory(q: Queryable, actor: Actor, outletId: string, categoryId: string) {
  await assertOutletStaff(q, actor, outletId);
  const items = await q.one<{ n: number }>(`select count(*) as n from menu_items where category_id = $1 and archived_at is null`, [categoryId]);
  if ((items?.n ?? 0) > 0) throw conflict("Move or archive this category's items first.");
  await q.query(`delete from menu_categories where id = $1 and outlet_id = $2`, [categoryId, outletId]);
}

export interface ItemInput {
  id?: string;
  categoryId: string | null;
  name: string;
  description?: string | null;
  price: number;
  imageUrl?: string | null;
  isVeg: boolean;
  foodCategory: string;
  tags: string[];
  prepMinutes: number;
  isAvailable: boolean;
  variants: { id?: string; name: string; price: number; isDefault: boolean }[];
  addons: { id?: string; name: string; price: number; isVeg: boolean }[];
}

function validateItem(i: ItemInput) {
  if (!i.name.trim() || i.name.length > 80) throw badRequest("Item name must be 1–80 characters.");
  if (!(i.price >= 0 && i.price <= 5000)) throw badRequest("Price must be between ₹0 and ₹5,000.");
  if (!Number.isInteger(i.prepMinutes) || i.prepMinutes < 1 || i.prepMinutes > 120) throw badRequest("Prep time must be 1–120 minutes.");
  if (!(FOOD_CATEGORY_IDS as readonly string[]).includes(i.foodCategory)) throw badRequest("Choose a food category.");
  if (i.tags.some((t) => !(ITEM_TAGS as readonly string[]).includes(t))) throw badRequest("Unknown tag.");
  if (i.imageUrl && !/^(\/images\/|\/api\/uploads\/|https:\/\/)/.test(i.imageUrl)) throw badRequest("Image must be an uploaded file or a library photo.");
  for (const v of i.variants) if (!v.name.trim() || !(v.price >= 0)) throw badRequest("Each size option needs a name and price.");
  for (const a of i.addons) if (!a.name.trim() || !(a.price >= 0)) throw badRequest("Each add-on needs a name and price.");
  if (i.variants.length && i.variants.filter((v) => v.isDefault).length !== 1) throw badRequest("Mark exactly one size option as default.");
}

export async function upsertItem(q: Queryable, after: After, actor: Actor, outletId: string, input: ItemInput) {
  await assertOutletStaff(q, actor, outletId);
  validateItem(input);
  if (input.categoryId) {
    const c = await q.one(`select 1 from menu_categories where id = $1 and outlet_id = $2`, [input.categoryId, outletId]);
    if (!c) throw badRequest("That category belongs to another outlet.");
  }
  let id = input.id;
  const values = [input.categoryId, input.name.trim(), input.description?.trim() || null, input.price, input.imageUrl || null, input.isVeg, input.foodCategory, input.tags, input.prepMinutes, input.isAvailable];
  if (id) {
    const own = await itemOutlet(q, id);
    if (own.outlet_id !== outletId) throw forbidden("That item belongs to another outlet.");
    await q.query(
      `update menu_items set category_id = $2, name = $3, description = $4, price = $5, image_url = $6, is_veg = $7, food_category = $8, tags = $9, prep_minutes = $10, is_available = $11 where id = $1`,
      [id, ...values],
    );
  } else {
    const r = await q.one<{ id: string }>(
      `insert into menu_items(outlet_id, category_id, name, description, price, image_url, is_veg, food_category, tags, prep_minutes, is_available, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,(select coalesce(max(sort_order),0)+1 from menu_items where outlet_id = $1)) returning id`,
      [outletId, ...values],
    );
    id = r!.id;
  }
  // Variants: keep ids that are still present, delete the rest, insert new.
  const keepV = input.variants.filter((v) => v.id).map((v) => v.id!);
  await q.query(`delete from menu_item_variants where item_id = $1 and not (id = any($2::uuid[]))`, [id, keepV]);
  for (const [i, v] of input.variants.entries()) {
    if (v.id) await q.query(`update menu_item_variants set name = $3, price = $4, is_default = $5, sort_order = $6 where id = $1 and item_id = $2`, [v.id, id, v.name.trim(), v.price, v.isDefault, i]);
    else await q.query(`insert into menu_item_variants(item_id, name, price, is_default, sort_order) values ($1,$2,$3,$4,$5)`, [id, v.name.trim(), v.price, v.isDefault, i]);
  }
  const keepA = input.addons.filter((a) => a.id).map((a) => a.id!);
  await q.query(`delete from menu_item_addons where item_id = $1 and not (id = any($2::uuid[]))`, [id, keepA]);
  for (const [i, a] of input.addons.entries()) {
    if (a.id) await q.query(`update menu_item_addons set name = $3, price = $4, is_veg = $5, sort_order = $6 where id = $1 and item_id = $2`, [a.id, id, a.name.trim(), a.price, a.isVeg, i]);
    else await q.query(`insert into menu_item_addons(item_id, name, price, is_veg, sort_order) values ($1,$2,$3,$4,$5)`, [id, a.name.trim(), a.price, a.isVeg, i]);
  }
  signal(after, "menu.changed", { roles: ["student"] });
  return id;
}

export async function setItemFlag(q: Queryable, after: After, actor: Actor, itemId: string, flag: "available" | "unavailable" | "sold_out_today" | "back_in_stock" | "archive" | "restore") {
  const it = await itemOutlet(q, itemId);
  await assertOutletStaff(q, actor, it.outlet_id);
  const p = istParts(new Date());
  const endOfDay = istDate(p.year, p.month, p.day + 1);
  const sql: Record<typeof flag, [string, unknown[]]> = {
    available: [`update menu_items set is_available = true where id = $1`, [itemId]],
    unavailable: [`update menu_items set is_available = false where id = $1`, [itemId]],
    sold_out_today: [`update menu_items set sold_out_until = $2 where id = $1`, [itemId, endOfDay]],
    back_in_stock: [`update menu_items set sold_out_until = null, is_available = true where id = $1`, [itemId]],
    archive: [`update menu_items set archived_at = now() where id = $1`, [itemId]],
    restore: [`update menu_items set archived_at = null where id = $1`, [itemId]],
  };
  await q.query(...sql[flag]);
  signal(after, "menu.changed", { roles: ["student"] });
  return it.name;
}

// ---------------------------------------------------------------------
// Outlet settings
// ---------------------------------------------------------------------
export async function outletSettings(q: Queryable, outletId: string) {
  const o = await q.one<Record<string, unknown>>(`select * from outlets where id = $1`, [outletId]);
  if (!o) throw notFound("Outlet");
  const hours = await q.query<{ day_of_week: number; opens: string; closes: string; is_closed: boolean }>(`select day_of_week, opens::text, closes::text, is_closed from outlet_hours where outlet_id = $1 order by day_of_week`, [outletId]);
  return { outlet: o, hours };
}

export interface OutletSettingsInput {
  name: string;
  tagline: string | null;
  description: string | null;
  cuisines: string[];
  bannerUrl: string | null;
  minOrderValue: number;
  packagingFee: number;
  avgPrepMinutes: number;
  slotIntervalMinutes: number;
  maxOrdersPerSlot: number;
  maxConcurrentPreparing: number;
  supportsPickup: boolean;
  supportsDelivery: boolean;
  acceptsCash: boolean;
  batchKitchenEnabled: boolean;
  batchWindowMinutes: number;
  hours: { day: number; opens: string; closes: string; isClosed: boolean }[];
}

export async function updateOutletSettings(q: Queryable, after: After, actor: Actor, outletId: string, s: OutletSettingsInput) {
  await assertOutletStaff(q, actor, outletId);
  if (!s.name.trim()) throw badRequest("Outlet name is required.");
  if (!s.supportsPickup && !s.supportsDelivery) throw badRequest("Enable pickup, delivery, or both.");
  if (![5, 10, 15, 20, 30].includes(s.slotIntervalMinutes)) throw badRequest("Slot interval must be 5, 10, 15, 20 or 30 minutes.");
  if (s.maxOrdersPerSlot < 1 || s.maxOrdersPerSlot > 200) throw badRequest("Orders per slot must be 1–200.");
  if (s.maxConcurrentPreparing < 1 || s.maxConcurrentPreparing > 100) throw badRequest("Kitchen capacity must be 1–100.");
  if (s.avgPrepMinutes < 1 || s.avgPrepMinutes > 180) throw badRequest("Prep time must be 1–180 minutes.");
  if (s.batchWindowMinutes < 5 || s.batchWindowMinutes > 60) throw badRequest("Batch window must be 5–60 minutes.");
  for (const h of s.hours) if (!/^\d{2}:\d{2}$/.test(h.opens) || !/^\d{2}:\d{2}$/.test(h.closes) || h.day < 1 || h.day > 7) throw badRequest("Opening hours must be HH:MM.");
  const before = await q.one<{ max_orders_per_slot: number }>(`select max_orders_per_slot from outlets where id = $1 for update`, [outletId]);
  await q.query(
    `update outlets set name = $2, tagline = $3, description = $4, cuisines = $5, banner_url = $6, min_order_value = $7, packaging_fee = $8, avg_prep_minutes = $9,
            slot_interval_minutes = $10, max_orders_per_slot = $11, max_concurrent_preparing = $12, supports_pickup = $13, supports_delivery = $14, accepts_cash = $15,
            batch_kitchen_enabled = $16, batch_window_minutes = $17 where id = $1`,
    [outletId, s.name.trim(), s.tagline?.trim() || null, s.description?.trim() || null, s.cuisines.map((c) => c.trim()).filter(Boolean).slice(0, 6), s.bannerUrl || null, s.minOrderValue, s.packagingFee,
      s.avgPrepMinutes, s.slotIntervalMinutes, s.maxOrdersPerSlot, s.maxConcurrentPreparing, s.supportsPickup, s.supportsDelivery, s.acceptsCash, s.batchKitchenEnabled, s.batchWindowMinutes],
  );
  // Future slots that used the old default capacity follow the new one (never below what's booked).
  if (before && before.max_orders_per_slot !== s.maxOrdersPerSlot) {
    await q.query(`update pickup_slots set capacity = greatest($3, booked_count) where outlet_id = $1 and slot_start > now() and capacity = $2 and not is_blocked`, [outletId, before.max_orders_per_slot, s.maxOrdersPerSlot]);
  }
  for (const h of s.hours) {
    await q.query(
      `insert into outlet_hours(outlet_id, day_of_week, opens, closes, is_closed) values ($1,$2,$3,$4,$5)
       on conflict (outlet_id, day_of_week) do update set opens = excluded.opens, closes = excluded.closes, is_closed = excluded.is_closed`,
      [outletId, h.day, h.opens, h.closes, h.isClosed],
    );
  }
  await audit(q, actor, "outlet.settings_updated", "outlet", outletId, { after: { ...s, hours: undefined } });
  signal(after, "outlet.changed", { roles: ["student", "admin"] });
}

export async function setAccepting(q: Queryable, after: After, actor: Actor, outletId: string, input: { accepting: boolean; closeForMinutes?: number | null; note?: string | null }) {
  await assertOutletStaff(q, actor, outletId);
  if (input.closeForMinutes) {
    if (input.closeForMinutes < 5 || input.closeForMinutes > 24 * 60) throw badRequest("Temporary closure must be 5 minutes to 24 hours.");
    await q.query(`update outlets set closed_until = now() + ($2 || ' minutes')::interval, closure_note = $3 where id = $1`, [outletId, String(input.closeForMinutes), input.note?.trim() || "Temporarily closed"]);
  } else {
    await q.query(`update outlets set is_accepting_orders = $2, closed_until = null, closure_note = case when $2 then null else coalesce($3, closure_note) end where id = $1`, [outletId, input.accepting, input.note?.trim() || null]);
  }
  await audit(q, actor, input.closeForMinutes ? "outlet.temporarily_closed" : input.accepting ? "outlet.opened" : "outlet.paused", "outlet", outletId, { metadata: input });
  signal(after, "outlet.changed", { roles: ["student", "admin"] });
}
