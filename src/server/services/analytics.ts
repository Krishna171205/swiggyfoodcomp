import type { Queryable } from "../db";
import { addMinutes, istDate, istParts } from "@/lib/time";
import { round2 } from "@/lib/money";

/**
 * Reporting queries. Everything is computed from orders in the database.
 * Seeded demo history is real rows (is_seed = true); every report returns
 * `seededShare` so the UI can label how much of a figure is demo data.
 *
 * Definitions
 *   GMV              total paid by students on non-cancelled orders (food + fees + tax)
 *   Food sales       subtotal − promo − Meal Pass discounts (what the outlet sold)
 *   Merchant revenue food sales − platform commission (estimate)
 *   Platform revenue commission + service fees + delivery-fee margin over partner pay (estimate)
 */
export interface Scope {
  outletId?: string | null;
  campusId?: string | null;
  from: Date;
  to: Date;
}

function where(s: Scope, alias = "o", start = 1) {
  const params: unknown[] = [s.from, s.to];
  const parts = [`${alias}.placed_at >= $${start}`, `${alias}.placed_at < $${start + 1}`];
  if (s.outletId) {
    params.push(s.outletId);
    parts.push(`${alias}.outlet_id = $${start + params.length - 1}`);
  }
  if (s.campusId) {
    params.push(s.campusId);
    parts.push(`${alias}.campus_id = $${start + params.length - 1}`);
  }
  return { sql: parts.join(" and "), params };
}

export function rangeDays(days: number, now = new Date()): Scope {
  const p = istParts(now);
  return { from: istDate(p.year, p.month, p.day - (days - 1)), to: addMinutes(now, 1) };
}

export function todayScope(now = new Date()): Scope {
  return rangeDays(1, now);
}

export async function summary(q: Queryable, s: Scope) {
  const w = where(s);
  const r = await q.one<{
    orders: number; completed: number; cancelled: number; active: number; gmv: number; food_sales: number; commission: number; service_fees: number; delivery_fees: number;
    partner_pay: number; aov: number | null; pickup: number; delivery: number; seeded: number; avg_prep: number | null; on_time: number; timed: number;
    delivered: number; delivery_done: number; pickup_done: number; pickups: number; students: number; repeat_students: number; discounts: number;
  }>(
    `with base as (
       select o.*, m.commission_rate,
              (select a.earnings from delivery_assignments a where a.order_id = o.id and a.status = 'delivered' limit 1) as partner_pay
         from orders o join outlets ot on ot.id = o.outlet_id join merchants m on m.id = ot.merchant_id
        where ${w.sql})
     select count(*) as orders,
            count(*) filter (where status = 'completed') as completed,
            count(*) filter (where status = 'cancelled') as cancelled,
            count(*) filter (where status not in ('completed','cancelled')) as active,
            coalesce(sum(total) filter (where status <> 'cancelled'), 0) as gmv,
            coalesce(sum(subtotal - discount - meal_pass_discount) filter (where status <> 'cancelled'), 0) as food_sales,
            coalesce(sum((subtotal - discount - meal_pass_discount) * commission_rate / 100) filter (where status <> 'cancelled'), 0) as commission,
            coalesce(sum(service_fee) filter (where status <> 'cancelled'), 0) as service_fees,
            coalesce(sum(delivery_fee) filter (where status <> 'cancelled'), 0) as delivery_fees,
            coalesce(sum(partner_pay) filter (where status = 'completed'), 0) as partner_pay,
            avg(total) filter (where status <> 'cancelled') as aov,
            count(*) filter (where fulfilment = 'pickup' and status <> 'cancelled') as pickup,
            count(*) filter (where fulfilment = 'delivery' and status <> 'cancelled') as delivery,
            count(*) filter (where is_seed) as seeded,
            avg(extract(epoch from (ready_at - preparing_at)) / 60) filter (where ready_at is not null and preparing_at is not null) as avg_prep,
            count(*) filter (where ready_at is not null and ready_at <= scheduled_for + interval '2 minutes') as on_time,
            count(*) filter (where ready_at is not null) as timed,
            count(*) filter (where fulfilment = 'delivery' and status = 'completed') as delivered,
            count(*) filter (where fulfilment = 'delivery' and status in ('completed','cancelled') and out_for_delivery_at is not null) as delivery_done,
            count(*) filter (where fulfilment = 'pickup' and status = 'completed') as pickup_done,
            count(*) filter (where fulfilment = 'pickup' and status in ('completed','cancelled') and ready_at is not null) as pickups,
            count(distinct student_id) as students,
            (select count(*) from (select student_id from base where status <> 'cancelled' group by student_id having count(*) > 1) x) as repeat_students,
            coalesce(sum(discount + meal_pass_discount) filter (where status <> 'cancelled'), 0) as discounts
       from base`,
    w.params,
  );
  const x = r!;
  const platformRevenue = round2(x.commission + x.service_fees + Math.max(0, x.delivery_fees - x.partner_pay));
  return {
    orders: x.orders, completed: x.completed, cancelled: x.cancelled, active: x.active,
    gmv: round2(x.gmv), foodSales: round2(x.food_sales), merchantRevenue: round2(x.food_sales - x.commission), platformRevenue,
    commission: round2(x.commission), serviceFees: round2(x.service_fees), deliveryFees: round2(x.delivery_fees), partnerPay: round2(x.partner_pay), discounts: round2(x.discounts),
    aov: round2(x.aov ?? 0), cancellationRate: x.orders ? (x.cancelled / x.orders) * 100 : 0,
    pickupShare: x.pickup + x.delivery ? (x.pickup / (x.pickup + x.delivery)) * 100 : 0, pickup: x.pickup, delivery: x.delivery,
    avgPrepMinutes: x.avg_prep ? Math.round(x.avg_prep * 10) / 10 : null, onTimeRate: x.timed ? (x.on_time / x.timed) * 100 : null,
    deliverySuccessRate: x.delivery_done ? (x.delivered / x.delivery_done) * 100 : null, pickupSuccessRate: x.pickups ? (x.pickup_done / x.pickups) * 100 : null,
    students: x.students, repeatRate: x.students ? (x.repeat_students / x.students) * 100 : 0,
    seededShare: x.orders ? (x.seeded / x.orders) * 100 : 0, seeded: x.seeded,
  };
}

export async function salesByDay(q: Queryable, s: Scope) {
  const w = where(s);
  const rows = await q.query<{ day: string; orders: number; gmv: number; food_sales: number; seeded: number }>(
    `select to_char(o.placed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, count(*) filter (where status <> 'cancelled') as orders,
            coalesce(sum(total) filter (where status <> 'cancelled'), 0) as gmv,
            coalesce(sum(subtotal - discount - meal_pass_discount) filter (where status <> 'cancelled'), 0) as food_sales,
            count(*) filter (where is_seed) as seeded
       from orders o where ${w.sql} group by 1 order by 1`,
    w.params,
  );
  // fill gaps
  const out: { day: string; label: string; orders: number; gmv: number; foodSales: number }[] = [];
  const map = new Map(rows.map((r) => [r.day, r]));
  for (let t = s.from.getTime(); t < s.to.getTime(); t += 86_400_000) {
    const p = istParts(new Date(t));
    const key = `${p.year}-${String(p.month + 1).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
    const r = map.get(key);
    out.push({ day: key, label: `${p.day}/${p.month + 1}`, orders: r?.orders ?? 0, gmv: round2(r?.gmv ?? 0), foodSales: round2(r?.food_sales ?? 0) });
  }
  return out;
}

export async function ordersByHour(q: Queryable, s: Scope) {
  const w = where(s);
  const rows = await q.query<{ h: number; n: number }>(
    `select extract(hour from o.placed_at at time zone 'Asia/Kolkata')::int as h, count(*) as n from orders o where ${w.sql} and status <> 'cancelled' group by 1 order by 1`,
    w.params,
  );
  const map = new Map(rows.map((r) => [r.h, r.n]));
  return Array.from({ length: 17 }, (_, i) => i + 7).map((h) => ({ hour: h, label: `${h % 12 || 12}${h >= 12 ? "p" : "a"}`, orders: map.get(h) ?? 0 }));
}

export async function topItems(q: Queryable, s: Scope, limit = 8) {
  const w = where(s);
  return q.query<{ name: string; outlet: string; qty: number; revenue: number }>(
    `select oi.item_name as name, ot.name as outlet, sum(oi.quantity) as qty, sum(oi.line_total) as revenue
       from order_items oi join orders o on o.id = oi.order_id join outlets ot on ot.id = o.outlet_id
      where ${w.sql} and o.status <> 'cancelled' group by 1, 2 order by qty desc limit ${Number(limit)}`,
    w.params,
  );
}

export async function revenueByCategory(q: Queryable, s: Scope) {
  const w = where(s);
  return q.query<{ category: string; revenue: number; qty: number }>(
    `select coalesce(oi.food_category, 'other') as category, sum(oi.line_total) as revenue, sum(oi.quantity) as qty
       from order_items oi join orders o on o.id = oi.order_id where ${w.sql} and o.status <> 'cancelled' group by 1 order by revenue desc`,
    w.params,
  );
}

export async function cancellationReasons(q: Queryable, s: Scope) {
  const w = where(s);
  return q.query<{ reason: string; by: string; n: number }>(
    `select coalesce(cancel_reason, 'Unspecified') as reason, coalesce(cancelled_by_role, 'system') as by, count(*) as n
       from orders o where ${w.sql} and status = 'cancelled' group by 1, 2 order by n desc limit 10`,
    w.params,
  );
}

export async function outletPerformance(q: Queryable, s: Scope) {
  const w = where(s);
  return q.query<{ id: string; name: string; slug: string; status: string; merchant: string; commission_rate: number; orders: number; gmv: number; food_sales: number; cancelled: number; avg_prep: number | null; rating: number }>(
    `select ot.id, ot.name, ot.slug, ot.status, m.business_name as merchant, m.commission_rate, ot.rating,
            count(o.id) filter (where o.status <> 'cancelled') as orders,
            coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as gmv,
            coalesce(sum(o.subtotal - o.discount - o.meal_pass_discount) filter (where o.status <> 'cancelled'), 0) as food_sales,
            count(o.id) filter (where o.status = 'cancelled') as cancelled,
            avg(extract(epoch from (o.ready_at - o.preparing_at)) / 60) filter (where o.ready_at is not null and o.preparing_at is not null) as avg_prep
       from outlets ot join merchants m on m.id = ot.merchant_id
       left join orders o on o.outlet_id = ot.id and ${w.sql}
      ${s.campusId ? `where ot.campus_id = $${w.params.length}` : ""}
      group by ot.id, m.business_name, m.commission_rate order by gmv desc`,
    w.params,
  );
}

export async function revenueByCampus(q: Queryable, s: Scope) {
  const w = where(s);
  return q.query<{ campus: string; orders: number; gmv: number }>(
    `select c.short_name as campus, count(o.id) filter (where o.status <> 'cancelled') as orders, coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as gmv
       from campuses c left join orders o on o.campus_id = c.id and ${w.sql} group by c.short_name order by gmv desc`,
    w.params,
  );
}

export async function offerRedemptions(q: Queryable, s: Scope) {
  return q.query<{ code: string; title: string; is_active: boolean; ends_at: Date | null; redemptions: number; discount: number; gmv: number }>(
    `select p.code, p.title, p.is_active, p.ends_at, count(r.id) filter (where r.status = 'applied') as redemptions,
            coalesce(sum(r.discount_amount) filter (where r.status = 'applied'), 0) as discount,
            coalesce(sum(o.total) filter (where r.status = 'applied'), 0) as gmv
       from promotions p left join promotion_redemptions r on r.promotion_id = p.id and r.created_at >= $1 and r.created_at < $2
       left join orders o on o.id = r.order_id
      group by p.id order by redemptions desc`,
    [s.from, s.to],
  );
}

export async function popularNow(q: Queryable, campusId: string, hours = 3) {
  return q.query<{ name: string; outlet: string; slug: string; image_url: string | null; qty: number; menu_item_id: string }>(
    `select oi.item_name as name, ot.name as outlet, ot.slug, i.image_url, sum(oi.quantity) as qty, oi.menu_item_id
       from order_items oi join orders o on o.id = oi.order_id join outlets ot on ot.id = o.outlet_id join menu_items i on i.id = oi.menu_item_id
      where o.campus_id = $1 and o.status <> 'cancelled'
        and extract(hour from o.placed_at at time zone 'Asia/Kolkata') between extract(hour from now() at time zone 'Asia/Kolkata') - $2 and extract(hour from now() at time zone 'Asia/Kolkata') + 1
        and o.placed_at > now() - interval '30 days'
      group by oi.item_name, ot.name, ot.slug, i.image_url, oi.menu_item_id order by qty desc limit 8`,
    [campusId, hours],
  );
}

export async function cuisinesByMeal(q: Queryable, campusId: string) {
  return q.query<{ meal: string; category: string; qty: number }>(
    `select case when h between 5 and 10 then 'Breakfast' when h between 11 and 14 then 'Lunch' when h between 15 and 18 then 'Snacks' when h between 19 and 22 then 'Dinner' else 'Late night' end as meal,
            category, sum(qty) as qty
       from (select extract(hour from o.placed_at at time zone 'Asia/Kolkata')::int as h, oi.food_category as category, oi.quantity as qty
               from order_items oi join orders o on o.id = oi.order_id where o.campus_id = $1 and o.status <> 'cancelled' and o.placed_at > now() - interval '30 days') t
      group by 1, 2 order by 1, 3 desc`,
    [campusId],
  );
}

/** Rows → CSV with proper escaping. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    if (v == null) return "";
    if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
    const s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
    // Neutralise spreadsheet formula injection.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

/** Order rows for CSV export. No student contact details are included. */
export async function ordersExport(q: Queryable, s: Scope) {
  const w = where(s);
  return q.query<Record<string, unknown>>(
    `select o.order_number, o.placed_at, ot.name as outlet, c.short_name as campus, o.fulfilment, o.status, o.scheduled_for,
            o.subtotal, o.discount, o.meal_pass_discount, o.packaging_fee, o.service_fee, o.delivery_fee, o.tax, o.coins_redeemed, o.total,
            o.payment_method, o.payment_status, o.cancel_reason, o.rating, o.is_seed as seeded_demo_data
       from orders o join outlets ot on ot.id = o.outlet_id join campuses c on c.id = o.campus_id
      where ${w.sql} order by o.placed_at desc limit 20000`,
    w.params,
  );
}
