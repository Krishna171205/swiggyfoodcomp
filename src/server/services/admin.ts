import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { badRequest, conflict, notFound } from "../errors";
import { audit, getSettings, notify, setSetting, signal } from "./platform";
import { applyTransition, lockOrder } from "./orders";
import type { After } from "./tx";
import { ROLES, type OrderStatus, type Role } from "@/lib/constants";
import { DEFAULT_SETTINGS, SETTING_META, type SettingKey } from "@/lib/settings";
import { slugify } from "@/lib/codes";
import { round2 } from "@/lib/money";

// ---------------------------------------------------------------------
// Overview counters (the KPI numbers come from analytics.summary)
// ---------------------------------------------------------------------
export async function adminCounters(q: Queryable) {
  const r = await q.one<Record<string, number>>(
    `select
       (select count(*) from merchants where status = 'pending') as pending_merchants,
       (select count(*) from refunds where status = 'requested') as open_refunds,
       (select count(*) from support_tickets where status <> 'resolved') as open_tickets,
       (select count(*) from orders where status in ('placed','accepted','preparing','ready','out_for_delivery')) as active_orders,
       (select count(*) from orders o where o.fulfilment = 'delivery' and o.status in ('accepted','preparing','ready')
          and not exists (select 1 from delivery_assignments a where a.order_id = o.id and a.status in ('assigned','accepted','at_merchant','picked_up','en_route','at_customer'))) as unassigned_deliveries,
       (select count(*) from delivery_partners where is_online and status = 'active') as partners_online,
       (select count(*) from delivery_partners where status = 'active') as partners_total,
       (select count(*) from outlets where status = 'active') as active_outlets,
       (select count(*) from outlets where status = 'active' and is_accepting_orders and (closed_until is null or closed_until < now())) as open_outlets,
       (select count(*) from profiles where role = 'student') as students,
       (select count(*) from orders where status in ('accepted','preparing') and scheduled_for < now()) as late_orders`,
  );
  return r!;
}

// ---------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------
export interface UserFilter {
  text?: string;
  role?: Role | null;
  status?: "active" | "suspended" | null;
}

export async function listUsers(q: Queryable, f: UserFilter = {}) {
  const params: unknown[] = [];
  const conds: string[] = [];
  if (f.text?.trim()) {
    params.push(`%${f.text.trim().toLowerCase()}%`);
    conds.push(`(lower(p.full_name) like $${params.length} or lower(p.email) like $${params.length} or lower(coalesce(p.student_id,'')) like $${params.length})`);
  }
  if (f.role) {
    params.push(f.role);
    conds.push(`p.role = $${params.length}`);
  }
  if (f.status) {
    params.push(f.status);
    conds.push(`p.status = $${params.length}`);
  }
  return q.query<{ id: string; email: string; full_name: string; role: Role; status: string; student_id: string | null; phone: string | null; last_seen_at: Date | null; created_at: Date; orders: number; outlets: string | null; deliveries: number }>(
    `select p.id, p.email, p.full_name, p.role, p.status, p.student_id, p.phone, p.last_seen_at, p.created_at,
            (select count(*) from orders o where o.student_id = p.id) as orders,
            (select string_agg(ol.name, ', ') from outlet_staff s join outlets ol on ol.id = s.outlet_id where s.profile_id = p.id) as outlets,
            (select count(*) from delivery_assignments a where a.partner_id = p.id and a.status = 'delivered') as deliveries
       from profiles p ${conds.length ? `where ${conds.join(" and ")}` : ""}
      order by case p.role when 'admin' then 0 when 'merchant' then 1 when 'delivery_partner' then 2 else 3 end, p.full_name
      limit 300`,
    params,
  );
}

export async function setUserStatus(q: Queryable, after: After, actor: Actor, userId: string, status: "active" | "suspended") {
  if (userId === actor.id) throw badRequest("You can't change your own account status.");
  const before = await q.one<{ status: string; role: string; email: string }>(`select status, role, email from profiles where id = $1 for update`, [userId]);
  if (!before) throw notFound("User");
  if (before.status === status) return;
  await q.query(`update profiles set status = $2 where id = $1`, [userId, status]);
  if (status === "suspended" && before.role === "delivery_partner") {
    await q.query(`update delivery_partners set is_online = false where id = $1`, [userId]);
  }
  await audit(q, actor, status === "suspended" ? "user.deactivated" : "user.reactivated", "profile", userId, { before: { status: before.status }, after: { status }, metadata: { email: before.email } });
  signal(after, "user.changed", { userIds: [userId], roles: ["admin"] });
}

export async function changeUserRole(q: Queryable, after: After, actor: Actor, userId: string, role: Role) {
  if (!(ROLES as readonly string[]).includes(role)) throw badRequest("Unknown role.");
  if (userId === actor.id) throw badRequest("You can't change your own role.");
  const before = await q.one<{ role: Role; email: string; campus_id: string | null }>(`select role, email, campus_id from profiles where id = $1 for update`, [userId]);
  if (!before) throw notFound("User");
  if (before.role === role) return;
  if (before.role === "delivery_partner") {
    const live = await q.one(`select 1 from delivery_assignments where partner_id = $1 and status in ('accepted','at_merchant','picked_up','en_route','at_customer')`, [userId]);
    if (live) throw conflict("This partner has a delivery in progress. Reassign it first.");
    await q.query(`update delivery_partners set is_online = false where id = $1`, [userId]);
  }
  await q.query(`update profiles set role = $2 where id = $1`, [userId, role]);
  if (role === "delivery_partner") {
    const campus = before.campus_id ?? (await q.one<{ id: string }>(`select id from campuses order by created_at limit 1`))?.id;
    await q.query(`insert into delivery_partners(id, campus_id) values ($1, $2) on conflict (id) do update set status = 'active'`, [userId, campus]);
  }
  await audit(q, actor, "user.role_changed", "profile", userId, { before: { role: before.role }, after: { role }, metadata: { email: before.email } });
  await notify(q, after, [userId], { kind: "account", title: "Your account role changed", body: `You now have ${role.replace("_", " ")} access. Sign in again if menus look out of date.` });
}

// ---------------------------------------------------------------------
// Merchants
// ---------------------------------------------------------------------
export async function listMerchants(q: Queryable, status?: string | null) {
  const rows = await q.query<{ id: string; business_name: string; contact_name: string; email: string; phone: string; business_category: string; proposed_location: string | null; operating_hours: string | null; fulfilment_methods: string[]; status: string; commission_rate: number; rejection_reason: string | null; created_at: Date; reviewed_at: Date | null; owner_name: string; owner_id: string; reviewer: string | null }>(
    `select m.id, m.business_name, m.contact_name, m.email, m.phone, m.business_category, m.proposed_location, m.operating_hours, m.fulfilment_methods, m.status,
            m.commission_rate, m.rejection_reason, m.created_at, m.reviewed_at, p.full_name as owner_name, m.owner_id, r.full_name as reviewer
       from merchants m join profiles p on p.id = m.owner_id left join profiles r on r.id = m.reviewed_by
      ${status ? "where m.status = $1" : ""}
      order by case m.status when 'pending' then 0 when 'approved' then 1 when 'suspended' then 2 else 3 end, m.created_at desc`,
    status ? [status] : [],
  );
  const outlets = await q.query<{ merchant_id: string; id: string; name: string; slug: string; status: string; items: number; orders_30d: number; gmv_30d: number }>(
    `select o.merchant_id, o.id, o.name, o.slug, o.status,
            (select count(*) from menu_items i where i.outlet_id = o.id and i.archived_at is null) as items,
            (select count(*) from orders x where x.outlet_id = o.id and x.placed_at > now() - interval '30 days' and x.status <> 'cancelled') as orders_30d,
            (select coalesce(sum(x.total), 0) from orders x where x.outlet_id = o.id and x.placed_at > now() - interval '30 days' and x.status = 'completed') as gmv_30d
       from outlets o order by o.name`,
  );
  return rows.map((m) => ({ ...m, outlets: outlets.filter((o) => o.merchant_id === m.id) }));
}

export type MerchantDecision = "approve" | "reject" | "suspend" | "reactivate";

export async function reviewMerchant(q: Queryable, after: After, actor: Actor, merchantId: string, decision: MerchantDecision, reason?: string | null) {
  const m = await q.one<{ id: string; owner_id: string; business_name: string; status: string; campus_id: string }>(`select id, owner_id, business_name, status, campus_id from merchants where id = $1 for update`, [merchantId]);
  if (!m) throw notFound("Merchant");
  const allowed: Record<MerchantDecision, string[]> = {
    approve: ["pending", "rejected"],
    reject: ["pending"],
    suspend: ["approved"],
    reactivate: ["suspended"],
  };
  if (!allowed[decision].includes(m.status)) throw conflict(`Can't ${decision} a merchant that is ${m.status}.`);
  if ((decision === "reject" || decision === "suspend") && !reason?.trim()) throw badRequest("Give a reason — the merchant will see it.");
  const next = { approve: "approved", reject: "rejected", suspend: "suspended", reactivate: "approved" }[decision];
  await q.query(`update merchants set status = $2, rejection_reason = $3, reviewed_by = $4, reviewed_at = now() where id = $1`, [merchantId, next, decision === "reject" ? reason!.trim() : null, actor.id]);

  if (decision === "approve" || decision === "reactivate") {
    await q.query(`update outlets set status = 'active' where merchant_id = $1 and status in ('pending','suspended')`, [merchantId]);
    // An application approved without an outlet gets one, paused until the merchant adds a menu and opens.
    const has = await q.one(`select 1 from outlets where merchant_id = $1`, [merchantId]);
    if (!has) {
      const cat = await q.one<{ business_category: string }>(`select business_category from merchants where id = $1`, [merchantId]);
      const outletId = await createOutlet(q, after, actor, { merchantId, name: m.business_name, locationId: null, cuisines: cat?.business_category ? [cat.business_category] : [] });
      await q.query(`update outlets set is_accepting_orders = false where id = $1`, [outletId]);
    }
    await q.query(`update profiles set role = 'merchant' where id = $1 and role = 'student'`, [m.owner_id]);
    await q.query(
      `insert into outlet_staff(outlet_id, profile_id, staff_role) select id, $2, 'owner' from outlets where merchant_id = $1 on conflict do nothing`,
      [merchantId, m.owner_id],
    );
  }
  if (decision === "suspend") {
    await q.query(`update outlets set status = 'suspended' where merchant_id = $1`, [merchantId]);
  }
  const titles: Record<MerchantDecision, [string, string]> = {
    approve: ["Your outlet is approved 🎉", `${m.business_name} is live on Grabbit Campus. Add your menu and open for orders.`],
    reject: ["Application not approved", reason?.trim() ?? ""],
    suspend: ["Outlet suspended", `${m.business_name} is hidden from students. Reason: ${reason?.trim()}`],
    reactivate: ["Outlet reactivated", `${m.business_name} is visible to students again.`],
  };
  await notify(q, after, [m.owner_id], { kind: `merchant_${decision}`, title: titles[decision][0], body: titles[decision][1], link: "/merchant" });
  await audit(q, actor, `merchant.${decision}`, "merchant", merchantId, { before: { status: m.status }, after: { status: next }, metadata: { reason: reason ?? null, business: m.business_name } });
  signal(after, "outlet.changed", { roles: ["student", "admin"], userIds: [m.owner_id] });
}

export async function setCommission(q: Queryable, actor: Actor, merchantId: string, rate: number) {
  if (!(rate >= 0 && rate <= 50)) throw badRequest("Commission must be 0–50%.");
  const before = await q.one<{ commission_rate: number }>(`select commission_rate from merchants where id = $1 for update`, [merchantId]);
  if (!before) throw notFound("Merchant");
  await q.query(`update merchants set commission_rate = $2 where id = $1`, [merchantId, round2(rate)]);
  await audit(q, actor, "merchant.commission_changed", "merchant", merchantId, { before: { commission_rate: before.commission_rate }, after: { commission_rate: round2(rate) } });
}

// ---------------------------------------------------------------------
// Outlets
// ---------------------------------------------------------------------
export async function adminOutlets(q: Queryable) {
  return q.query<{ id: string; slug: string; name: string; status: string; is_accepting_orders: boolean; closed_until: Date | null; is_featured: boolean; merchant: string; merchant_status: string; merchant_id: string; location: string | null; location_id: string | null; max_orders_per_slot: number; max_concurrent_preparing: number; slot_interval_minutes: number; supports_pickup: boolean; supports_delivery: boolean; accepts_cash: boolean; batch_kitchen_enabled: boolean; rating: number; items: number; active_orders: number; orders_today: number; staff: string | null }>(
    `select o.id, o.slug, o.name, o.status, o.is_accepting_orders, o.closed_until, o.is_featured, m.business_name as merchant, m.status as merchant_status, m.id as merchant_id,
            l.name as location, o.location_id, o.max_orders_per_slot, o.max_concurrent_preparing, o.slot_interval_minutes, o.supports_pickup, o.supports_delivery, o.accepts_cash,
            o.batch_kitchen_enabled, o.rating,
            (select count(*) from menu_items i where i.outlet_id = o.id and i.archived_at is null) as items,
            (select count(*) from orders x where x.outlet_id = o.id and x.status in ('placed','accepted','preparing','ready','out_for_delivery')) as active_orders,
            (select count(*) from orders x where x.outlet_id = o.id and x.placed_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') as orders_today,
            (select string_agg(p.full_name, ', ') from outlet_staff s join profiles p on p.id = s.profile_id where s.outlet_id = o.id) as staff
       from outlets o join merchants m on m.id = o.merchant_id left join campus_locations l on l.id = o.location_id
      order by case o.status when 'pending' then 0 when 'active' then 1 else 2 end, o.name`,
  );
}

export interface OutletPolicyInput {
  status?: "active" | "suspended";
  isFeatured?: boolean;
  isAcceptingOrders?: boolean;
  locationId?: string | null;
  maxOrdersPerSlot?: number;
  maxConcurrentPreparing?: number;
  slotIntervalMinutes?: number;
  supportsPickup?: boolean;
  supportsDelivery?: boolean;
  acceptsCash?: boolean;
  batchKitchenEnabled?: boolean;
}

export async function updateOutletPolicy(q: Queryable, after: After, actor: Actor, outletId: string, p: OutletPolicyInput) {
  const before = await q.one<Record<string, unknown>>(`select status, is_featured, is_accepting_orders, location_id, max_orders_per_slot, max_concurrent_preparing, slot_interval_minutes, supports_pickup, supports_delivery, accepts_cash, batch_kitchen_enabled, merchant_id from outlets where id = $1 for update`, [outletId]);
  if (!before) throw notFound("Outlet");
  if (p.status === "active") {
    const m = await q.one<{ status: string }>(`select status from merchants where id = $1`, [before.merchant_id]);
    if (m?.status !== "approved") throw conflict("Approve the merchant before activating its outlet.");
  }
  if (p.slotIntervalMinutes !== undefined && ![5, 10, 15, 20, 30].includes(p.slotIntervalMinutes)) throw badRequest("Slot interval must be 5, 10, 15, 20 or 30.");
  if (p.maxOrdersPerSlot !== undefined && (p.maxOrdersPerSlot < 1 || p.maxOrdersPerSlot > 200)) throw badRequest("Orders per slot must be 1–200.");
  if (p.maxConcurrentPreparing !== undefined && (p.maxConcurrentPreparing < 1 || p.maxConcurrentPreparing > 100)) throw badRequest("Kitchen capacity must be 1–100.");
  const pickup = p.supportsPickup ?? (before.supports_pickup as boolean);
  const delivery = p.supportsDelivery ?? (before.supports_delivery as boolean);
  if (!pickup && !delivery) throw badRequest("An outlet needs pickup, delivery, or both.");
  const map: [keyof OutletPolicyInput, string][] = [
    ["status", "status"], ["isFeatured", "is_featured"], ["isAcceptingOrders", "is_accepting_orders"], ["locationId", "location_id"], ["maxOrdersPerSlot", "max_orders_per_slot"],
    ["maxConcurrentPreparing", "max_concurrent_preparing"], ["slotIntervalMinutes", "slot_interval_minutes"], ["supportsPickup", "supports_pickup"],
    ["supportsDelivery", "supports_delivery"], ["acceptsCash", "accepts_cash"], ["batchKitchenEnabled", "batch_kitchen_enabled"],
  ];
  const sets: string[] = [];
  const params: unknown[] = [outletId];
  const changed: Record<string, unknown> = {};
  for (const [k, col] of map) {
    if (p[k] === undefined) continue;
    params.push(p[k]);
    sets.push(`${col} = $${params.length}`);
    changed[col] = p[k];
  }
  if (!sets.length) return;
  await q.query(`update outlets set ${sets.join(", ")} where id = $1`, params);
  await audit(q, actor, "outlet.policy_updated", "outlet", outletId, { before: Object.fromEntries(Object.keys(changed).map((k) => [k, before[k]])), after: changed });
  signal(after, "outlet.changed", { roles: ["student", "admin", "merchant"] });
}

export async function createOutlet(q: Queryable, after: After, actor: Actor, input: { merchantId: string; name: string; locationId: string | null; cuisines: string[] }) {
  const m = await q.one<{ id: string; campus_id: string; status: string; owner_id: string }>(`select id, campus_id, status, owner_id from merchants where id = $1`, [input.merchantId]);
  if (!m) throw notFound("Merchant");
  if (!input.name.trim()) throw badRequest("Outlet name is required.");
  const settings = await getSettings(q);
  const base = slugify(input.name) || "outlet";
  let slug = base;
  for (let i = 2; await q.one(`select 1 from outlets where slug = $1`, [slug]); i++) slug = `${base}-${i}`;
  const r = await q.one<{ id: string }>(
    `insert into outlets(merchant_id, campus_id, location_id, slug, name, cuisines, status, slot_interval_minutes, max_orders_per_slot, batch_kitchen_enabled, is_demo)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false) returning id`,
    [m.id, m.campus_id, input.locationId, slug, input.name.trim(), input.cuisines, m.status === "approved" ? "active" : "pending", settings.pickup_slot_interval_min, settings.max_orders_per_slot, settings.batch_kitchen_default],
  );
  await q.query(`insert into outlet_staff(outlet_id, profile_id, staff_role) values ($1,$2,'owner') on conflict do nothing`, [r!.id, m.owner_id]);
  for (let d = 1; d <= 7; d++) await q.query(`insert into outlet_hours(outlet_id, day_of_week, opens, closes) values ($1,$2,'09:00','22:00')`, [r!.id, d]);
  await audit(q, actor, "outlet.created", "outlet", r!.id, { after: { name: input.name, merchant: m.id } });
  signal(after, "outlet.changed", { roles: ["admin"], userIds: [m.owner_id] });
  return r!.id;
}

// ---------------------------------------------------------------------
// Campuses, zones, locations
// ---------------------------------------------------------------------
export async function campusConfig(q: Queryable) {
  const [campuses, zones, locations] = await Promise.all([
    q.query<{ id: string; code: string; name: string; short_name: string; city: string; address: string | null; is_active: boolean; opens_at: string; closes_at: string; delivery_enabled: boolean; service_fee: number; max_active_orders_per_student: number; outlets: number }>(
      `select c.id, c.code, c.name, c.short_name, c.city, c.address, c.is_active, c.opens_at::text, c.closes_at::text, c.delivery_enabled, c.service_fee, c.max_active_orders_per_student,
              (select count(*) from outlets o where o.campus_id = c.id) as outlets
         from campuses c order by c.name`,
    ),
    q.query<{ id: string; campus_id: string; name: string; description: string | null; delivery_fee: number; eta_minutes: number; max_distance_m: number; is_active: boolean }>(`select id, campus_id, name, description, delivery_fee, eta_minutes, max_distance_m, is_active from delivery_zones order by delivery_fee, name`),
    q.query<{ id: string; campus_id: string; zone_id: string | null; name: string; kind: string; description: string | null; map_x: number; map_y: number; is_pickup_point: boolean; is_delivery_point: boolean; is_active: boolean }>(`select id, campus_id, zone_id, name, kind, description, map_x, map_y, is_pickup_point, is_delivery_point, is_active from campus_locations order by kind, name`),
  ]);
  return { campuses, zones, locations };
}

export interface CampusInput {
  id?: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  address: string | null;
  isActive: boolean;
  opensAt: string;
  closesAt: string;
  deliveryEnabled: boolean;
  serviceFee: number;
  maxActiveOrders: number;
}

export async function upsertCampus(q: Queryable, actor: Actor, c: CampusInput) {
  if (!c.name.trim() || !c.code.trim() || !c.shortName.trim() || !c.city.trim()) throw badRequest("Name, code, short name and city are required.");
  if (!/^\d{2}:\d{2}/.test(c.opensAt) || !/^\d{2}:\d{2}/.test(c.closesAt)) throw badRequest("Times must be HH:MM.");
  if (c.serviceFee < 0 || c.serviceFee > 100) throw badRequest("Service fee must be ₹0–100.");
  if (c.maxActiveOrders < 1 || c.maxActiveOrders > 20) throw badRequest("Active-order limit must be 1–20.");
  const vals = [c.code.trim().toUpperCase(), c.name.trim(), c.shortName.trim(), c.city.trim(), c.address?.trim() || null, c.isActive, c.opensAt, c.closesAt, c.deliveryEnabled, c.serviceFee, c.maxActiveOrders];
  try {
    if (c.id) {
      const before = await q.one(`select * from campuses where id = $1`, [c.id]);
      if (!before) throw notFound("Campus");
      await q.query(`update campuses set code=$2, name=$3, short_name=$4, city=$5, address=$6, is_active=$7, opens_at=$8, closes_at=$9, delivery_enabled=$10, service_fee=$11, max_active_orders_per_student=$12 where id = $1`, [c.id, ...vals]);
      await audit(q, actor, "campus.updated", "campus", c.id, { before, after: c });
      return c.id;
    }
    const r = await q.one<{ id: string }>(`insert into campuses(code, name, short_name, city, address, is_active, opens_at, closes_at, delivery_enabled, service_fee, max_active_orders_per_student) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, vals);
    await audit(q, actor, "campus.created", "campus", r!.id, { after: c });
    return r!.id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict("A campus with that code already exists.");
    throw e;
  }
}

export interface ZoneInput { id?: string; campusId: string; name: string; description: string | null; deliveryFee: number; etaMinutes: number; maxDistanceM: number; isActive: boolean }

export async function upsertZone(q: Queryable, actor: Actor, z: ZoneInput) {
  if (!z.name.trim()) throw badRequest("Zone name is required.");
  if (z.deliveryFee < 0 || z.deliveryFee > 200) throw badRequest("Delivery fee must be ₹0–200.");
  if (z.etaMinutes < 1 || z.etaMinutes > 120) throw badRequest("ETA must be 1–120 minutes.");
  if (z.maxDistanceM < 50 || z.maxDistanceM > 20000) throw badRequest("Distance must be 50–20,000 m.");
  try {
    if (z.id) {
      await q.query(`update delivery_zones set name=$2, description=$3, delivery_fee=$4, eta_minutes=$5, max_distance_m=$6, is_active=$7 where id = $1`, [z.id, z.name.trim(), z.description?.trim() || null, z.deliveryFee, z.etaMinutes, z.maxDistanceM, z.isActive]);
      await audit(q, actor, "zone.updated", "delivery_zone", z.id, { after: z });
      return z.id;
    }
    const r = await q.one<{ id: string }>(`insert into delivery_zones(campus_id, name, description, delivery_fee, eta_minutes, max_distance_m, is_active) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [z.campusId, z.name.trim(), z.description?.trim() || null, z.deliveryFee, z.etaMinutes, z.maxDistanceM, z.isActive]);
    await audit(q, actor, "zone.created", "delivery_zone", r!.id, { after: z });
    return r!.id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict("A zone with that name already exists on this campus.");
    throw e;
  }
}

export interface LocationInput { id?: string; campusId: string; zoneId: string | null; name: string; kind: string; description: string | null; mapX: number; mapY: number; isPickupPoint: boolean; isDeliveryPoint: boolean; isActive: boolean }

export async function upsertLocation(q: Queryable, actor: Actor, l: LocationInput) {
  if (!l.name.trim()) throw badRequest("Location name is required.");
  if (!(l.mapX >= 0 && l.mapX <= 100 && l.mapY >= 0 && l.mapY <= 100)) throw badRequest("Map position must be 0–100 on each axis.");
  const vals = [l.zoneId, l.name.trim(), l.kind, l.description?.trim() || null, l.mapX, l.mapY, l.isPickupPoint, l.isDeliveryPoint, l.isActive];
  try {
    if (l.id) {
      await q.query(`update campus_locations set zone_id=$2, name=$3, kind=$4, description=$5, map_x=$6, map_y=$7, is_pickup_point=$8, is_delivery_point=$9, is_active=$10 where id = $1`, [l.id, ...vals]);
      await audit(q, actor, "location.updated", "campus_location", l.id, { after: l });
      return l.id;
    }
    const r = await q.one<{ id: string }>(`insert into campus_locations(campus_id, zone_id, name, kind, description, map_x, map_y, is_pickup_point, is_delivery_point, is_active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [l.campusId, ...vals]);
    await audit(q, actor, "location.created", "campus_location", r!.id, { after: l });
    return r!.id;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "23505") throw conflict("A location with that name already exists on this campus.");
    if (code === "23514") throw badRequest("Choose a valid location type.");
    throw e;
  }
}

// ---------------------------------------------------------------------
// Order oversight
// ---------------------------------------------------------------------
export interface AdminOrderFilter {
  text?: string;
  status?: OrderStatus | "active" | "issues" | null;
  outletId?: string | null;
  fulfilment?: "pickup" | "delivery" | null;
  days?: number;
  limit?: number;
}

export async function adminOrders(q: Queryable, f: AdminOrderFilter = {}) {
  const params: unknown[] = [];
  const conds: string[] = [];
  if (f.text?.trim()) {
    params.push(`%${f.text.trim().toLowerCase()}%`);
    conds.push(`(lower(o.order_number) like $${params.length} or lower(p.full_name) like $${params.length} or lower(p.email) like $${params.length})`);
  }
  if (f.status === "active") conds.push(`o.status in ('placed','accepted','preparing','ready','out_for_delivery')`);
  else if (f.status === "issues") conds.push(`(o.payment_status in ('refund_requested','failed') or (o.status in ('accepted','preparing') and o.scheduled_for < now()) or exists (select 1 from support_tickets t where t.order_id = o.id and t.status <> 'resolved'))`);
  else if (f.status) {
    params.push(f.status);
    conds.push(`o.status = $${params.length}`);
  }
  if (f.outletId) {
    params.push(f.outletId);
    conds.push(`o.outlet_id = $${params.length}`);
  }
  if (f.fulfilment) {
    params.push(f.fulfilment);
    conds.push(`o.fulfilment = $${params.length}`);
  }
  if (f.days) {
    params.push(f.days);
    conds.push(`o.placed_at > now() - ($${params.length} || ' days')::interval`);
  }
  params.push(Math.min(f.limit ?? 100, 500));
  return q.query<{ id: string; order_number: string; status: OrderStatus; fulfilment: "pickup" | "delivery"; total: number; payment_method: string; payment_status: string; placed_at: Date; scheduled_for: Date; student: string; student_email: string; outlet: string; outlet_id: string; is_seed: boolean; cancel_reason: string | null; delivery_status: string | null; open_refund: boolean; late: boolean }>(
    `select o.id, o.order_number, o.status, o.fulfilment, o.total, o.payment_method, o.payment_status, o.placed_at, o.scheduled_for, p.full_name as student, p.email as student_email,
            ol.name as outlet, o.outlet_id, o.is_seed, o.cancel_reason,
            (select a.status from delivery_assignments a where a.order_id = o.id order by a.created_at desc limit 1) as delivery_status,
            exists (select 1 from refunds r where r.order_id = o.id and r.status = 'requested') as open_refund,
            (o.status in ('accepted','preparing') and o.scheduled_for < now()) as late
       from orders o join profiles p on p.id = o.student_id join outlets ol on ol.id = o.outlet_id
      ${conds.length ? `where ${conds.join(" and ")}` : ""}
      order by o.placed_at desc limit $${params.length}`,
    params,
  );
}

/** Admin moves an order through the same state machine as everyone else — no bypass. */
export async function adminOrderTransition(q: Queryable, after: After, actor: Actor, orderId: string, to: OrderStatus, reason?: string | null) {
  const order = await lockOrder(q, orderId);
  // A failed delivery is reported by the partner (it closes their assignment); admins cancel instead.
  if (order.status === "out_for_delivery" && to === "ready") throw conflict("The partner has the food. Ask them to report the failed delivery, or cancel the order.");
  await applyTransition(q, after, actor, order, to, { cancelReason: reason, note: reason ?? "Updated by admin" });
}

export async function listRefunds(q: Queryable, status?: string | null) {
  return q.query<{ id: string; order_id: string; order_number: string; amount: number; reason: string; status: string; note: string | null; created_at: Date; processed_at: Date | null; student: string; outlet: string; order_total: number; requested_by_name: string | null; processed_by_name: string | null }>(
    `select r.id, r.order_id, o.order_number, r.amount, r.reason, r.status, r.note, r.created_at, r.processed_at, p.full_name as student, ol.name as outlet, o.total as order_total,
            rb.full_name as requested_by_name, pb.full_name as processed_by_name
       from refunds r join orders o on o.id = r.order_id join profiles p on p.id = o.student_id join outlets ol on ol.id = o.outlet_id
       left join profiles rb on rb.id = r.requested_by left join profiles pb on pb.id = r.processed_by
      ${status ? "where r.status = $1" : ""}
      order by case r.status when 'requested' then 0 else 1 end, r.created_at desc limit 200`,
    status ? [status] : [],
  );
}

async function refundedSoFar(q: Queryable, orderId: string) {
  const r = await q.one<{ s: number }>(`select coalesce(sum(amount), 0) as s from refunds where order_id = $1 and status = 'processed'`, [orderId]);
  return r?.s ?? 0;
}

/** Approve or reject a student's refund request. Approved refunds are simulated (no real money moves). */
export async function decideRefund(q: Queryable, after: After, actor: Actor, refundId: string, approve: boolean, note: string | null, amount?: number | null) {
  const r = await q.one<{ id: string; order_id: string; amount: number; status: string }>(`select id, order_id, amount, status from refunds where id = $1 for update`, [refundId]);
  if (!r) throw notFound("Refund");
  if (r.status !== "requested") throw conflict("This refund has already been decided.");
  const o = await lockOrder(q, r.order_id);
  if (approve) {
    const max = round2(o.total - (await refundedSoFar(q, o.id)));
    const amt = round2(amount ?? r.amount);
    if (!(amt > 0) || amt > max) throw badRequest(`Refund must be between ₹1 and ₹${max}.`);
    const pay = await q.one<{ id: string }>(`select id from payments where order_id = $1 order by created_at desc limit 1`, [o.id]);
    await q.query(`update refunds set status = 'processed', amount = $2, payment_id = $3, processed_by = $4, processed_at = now(), note = $5 where id = $1`, [refundId, amt, pay?.id ?? null, actor.id, note?.trim() || "Simulated refund approved"]);
    const full = amt >= max;
    await q.query(`update orders set payment_status = $2 where id = $1`, [o.id, full ? "refunded" : "paid"]);
    if (full) await q.query(`update payments set status = 'refunded' where order_id = $1`, [o.id]);
    await notify(q, after, [o.student_id], { kind: "refund_processed", title: `Refund approved for ${o.order_number}`, body: `₹${amt} simulated refund — demo only, no real money moved.`, link: `/orders/${o.id}`, orderId: o.id });
  } else {
    if (!note?.trim()) throw badRequest("Add a short note explaining the decision.");
    await q.query(`update refunds set status = 'rejected', processed_by = $2, processed_at = now(), note = $3 where id = $1`, [refundId, actor.id, note.trim()]);
    await q.query(`update orders set payment_status = 'paid' where id = $1 and payment_status = 'refund_requested'`, [o.id]);
    await notify(q, after, [o.student_id], { kind: "refund_rejected", title: `Refund request for ${o.order_number} declined`, body: note.trim(), link: `/orders/${o.id}`, orderId: o.id });
  }
  await audit(q, actor, approve ? "refund.approved" : "refund.rejected", "refund", refundId, { before: { status: "requested" }, after: { status: approve ? "processed" : "rejected", amount: amount ?? r.amount }, metadata: { order: o.order_number, note } });
  signal(after, "order.changed", { userIds: [o.student_id], roles: ["admin"] });
}

/** Admin-initiated (goodwill or partial) refund on a paid order. Simulated. */
export async function issueRefund(q: Queryable, after: After, actor: Actor, orderId: string, amount: number, reason: string) {
  const o = await lockOrder(q, orderId);
  if (o.payment_status !== "paid" && o.payment_status !== "refund_requested") throw conflict("Only paid orders can be refunded.");
  if (!reason.trim()) throw badRequest("Give a reason for the refund.");
  const max = round2(o.total - (await refundedSoFar(q, o.id)));
  const amt = round2(amount);
  if (!(amt > 0) || amt > max) throw badRequest(`Refund must be between ₹1 and ₹${max}.`);
  const pay = await q.one<{ id: string }>(`select id from payments where order_id = $1 order by created_at desc limit 1`, [o.id]);
  // Close any open student request as part of this refund.
  const closed = await q.query(
    `update refunds set status = 'processed', amount = $2, payment_id = $3, processed_by = $4, processed_at = now(), note = $5 where order_id = $1 and status = 'requested' returning id`,
    [o.id, amt, pay?.id ?? null, actor.id, reason.trim()],
  );
  if (!closed.length) {
    await q.query(`insert into refunds(order_id, payment_id, amount, reason, status, requested_by, processed_by, note, processed_at) values ($1,$2,$3,$4,'processed',$5,$5,'Issued by admin (simulated)', now())`, [o.id, pay?.id ?? null, amt, reason.trim(), actor.id]);
  }
  const full = amt >= max;
  await q.query(`update orders set payment_status = $2 where id = $1`, [o.id, full ? "refunded" : "paid"]);
  if (full) await q.query(`update payments set status = 'refunded' where order_id = $1`, [o.id]);
  await notify(q, after, [o.student_id], { kind: "refund_processed", title: `Refund issued for ${o.order_number}`, body: `₹${amt} simulated refund — demo only, no real money moved.`, link: `/orders/${o.id}`, orderId: o.id });
  await audit(q, actor, "refund.issued", "order", o.id, { after: { amount: amt, full }, metadata: { reason: reason.trim(), order: o.order_number } });
  signal(after, "order.changed", { userIds: [o.student_id], roles: ["admin"] });
}

export async function supportTickets(q: Queryable) {
  return q.query<{ id: string; subject: string; message: string; status: string; created_at: Date; user_name: string; order_id: string | null; order_number: string | null }>(
    `select t.id, t.subject, t.message, t.status, t.created_at, p.full_name as user_name, t.order_id, o.order_number
       from support_tickets t join profiles p on p.id = t.user_id left join orders o on o.id = t.order_id
      order by case t.status when 'resolved' then 1 else 0 end, t.created_at desc limit 100`,
  );
}

export async function resolveTicket(q: Queryable, after: After, actor: Actor, ticketId: string) {
  const t = await q.one<{ user_id: string; subject: string; status: string }>(`select user_id, subject, status from support_tickets where id = $1 for update`, [ticketId]);
  if (!t) throw notFound("Ticket");
  if (t.status === "resolved") return;
  await q.query(`update support_tickets set status = 'resolved', resolved_at = now() where id = $1`, [ticketId]);
  await notify(q, after, [t.user_id], { kind: "support", title: "Support request resolved", body: t.subject });
  await audit(q, actor, "support.resolved", "support_ticket", ticketId, { before: { status: t.status }, after: { status: "resolved" } });
}

// ---------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------
export async function adminPromotions(q: Queryable) {
  return q.query<{ id: string; code: string; title: string; description: string | null; discount_type: "percent" | "flat"; discount_value: number; max_discount: number | null; min_order_value: number; starts_at: Date; ends_at: Date | null; usage_limit_total: number | null; usage_limit_per_user: number; campus_id: string | null; outlet_id: string | null; outlet: string | null; is_active: boolean; redemptions: number; discount_given: number }>(
    `select p.id, p.code, p.title, p.description, p.discount_type, p.discount_value, p.max_discount, p.min_order_value, p.starts_at, p.ends_at, p.usage_limit_total, p.usage_limit_per_user,
            p.campus_id, p.outlet_id, o.name as outlet, p.is_active,
            (select count(*) from promotion_redemptions r where r.promotion_id = p.id and r.status = 'applied') as redemptions,
            (select coalesce(sum(r.discount_amount), 0) from promotion_redemptions r where r.promotion_id = p.id and r.status = 'applied') as discount_given
       from promotions p left join outlets o on o.id = p.outlet_id
      order by p.is_active desc, p.created_at desc`,
  );
}

export interface PromotionInput {
  id?: string;
  code: string;
  title: string;
  description: string | null;
  discountType: "percent" | "flat";
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number;
  startsAt: Date;
  endsAt: Date | null;
  usageLimitTotal: number | null;
  usageLimitPerUser: number;
  campusId: string | null;
  outletId: string | null;
  isActive: boolean;
}

export async function upsertPromotion(q: Queryable, after: After, actor: Actor, p: PromotionInput) {
  const code = p.code.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,24}$/.test(code)) throw badRequest("Code must be 3–24 letters or digits.");
  if (!p.title.trim()) throw badRequest("Give the offer a title.");
  if (!(p.discountValue > 0)) throw badRequest("Discount must be more than zero.");
  if (p.discountType === "percent" && p.discountValue > 100) throw badRequest("Percent discounts can't exceed 100%.");
  if (p.maxDiscount !== null && !(p.maxDiscount > 0)) throw badRequest("Max discount must be more than zero.");
  if (p.minOrderValue < 0) throw badRequest("Minimum order can't be negative.");
  if (p.endsAt && p.endsAt <= p.startsAt) throw badRequest("End date must be after the start date.");
  if (p.usageLimitPerUser < 1) throw badRequest("Per-student limit must be at least 1.");
  if (p.usageLimitTotal !== null && p.usageLimitTotal < 1) throw badRequest("Total limit must be at least 1.");
  const vals = [code, p.title.trim(), p.description?.trim() || null, p.discountType, p.discountValue, p.maxDiscount, p.minOrderValue, p.startsAt, p.endsAt, p.usageLimitTotal, p.usageLimitPerUser, p.campusId, p.outletId, p.isActive];
  try {
    let id = p.id;
    if (id) {
      const before = await q.one(`select * from promotions where id = $1 for update`, [id]);
      if (!before) throw notFound("Promotion");
      await q.query(
        `update promotions set code=$2, title=$3, description=$4, discount_type=$5, discount_value=$6, max_discount=$7, min_order_value=$8, starts_at=$9, ends_at=$10,
                usage_limit_total=$11, usage_limit_per_user=$12, campus_id=$13, outlet_id=$14, is_active=$15 where id = $1`,
        [id, ...vals],
      );
      await audit(q, actor, "promotion.updated", "promotion", id, { before, after: { ...p, code } });
    } else {
      const r = await q.one<{ id: string }>(
        `insert into promotions(code, title, description, discount_type, discount_value, max_discount, min_order_value, starts_at, ends_at, usage_limit_total, usage_limit_per_user, campus_id, outlet_id, is_active, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
        [...vals, actor.id],
      );
      id = r!.id;
      await audit(q, actor, "promotion.created", "promotion", id, { after: { ...p, code } });
    }
    signal(after, "promotions.changed", { roles: ["student"] });
    return id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict("That promo code is already in use.");
    throw e;
  }
}

export async function togglePromotion(q: Queryable, after: After, actor: Actor, id: string, active: boolean) {
  const r = await q.query(`update promotions set is_active = $2 where id = $1 returning code`, [id, active]);
  if (!r.length) throw notFound("Promotion");
  await audit(q, actor, active ? "promotion.activated" : "promotion.deactivated", "promotion", id, { after: { is_active: active } });
  signal(after, "promotions.changed", { roles: ["student"] });
}

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------
export async function saveSettings(q: Queryable, after: After, actor: Actor, changes: Partial<Record<SettingKey, number | boolean>>) {
  const current = await getSettings(q);
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  for (const [k, v] of Object.entries(changes) as [SettingKey, number | boolean][]) {
    if (!(k in DEFAULT_SETTINGS)) throw badRequest(`Unknown setting ${k}.`);
    const meta = SETTING_META[k];
    const isBool = typeof DEFAULT_SETTINGS[k] === "boolean";
    if (isBool !== (typeof v === "boolean")) throw badRequest(`${meta.label} has the wrong type.`);
    if (!isBool) {
      const n = v as number;
      if (!Number.isFinite(n)) throw badRequest(`${meta.label} must be a number.`);
      if ((meta.min !== undefined && n < meta.min) || (meta.max !== undefined && n > meta.max)) throw badRequest(`${meta.label} must be between ${meta.min} and ${meta.max}.`);
      if (k === "pickup_slot_interval_min" && ![5, 10, 15, 20, 30].includes(n)) throw badRequest("Slot interval must be 5, 10, 15, 20 or 30.");
    }
    if (current[k] === v) continue;
    diff[k] = { before: current[k], after: v };
    await setSetting(q, actor, k, v);
  }
  if (Object.keys(diff).length) {
    await audit(q, actor, "settings.updated", "platform_settings", null, { before: Object.fromEntries(Object.entries(diff).map(([k, d]) => [k, d.before])), after: Object.fromEntries(Object.entries(diff).map(([k, d]) => [k, d.after])) });
    signal(after, "settings.changed", { roles: ["student", "merchant", "admin", "delivery_partner"] });
  }
  return Object.keys(diff).length;
}

// ---------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------
export async function auditLogs(q: Queryable, f: { text?: string; entityType?: string | null; actorRole?: string | null; limit?: number } = {}) {
  const params: unknown[] = [];
  const conds: string[] = [];
  if (f.text?.trim()) {
    params.push(`%${f.text.trim().toLowerCase()}%`);
    conds.push(`(lower(a.action) like $${params.length} or lower(coalesce(p.full_name,'')) like $${params.length} or lower(coalesce(a.entity_id,'')) like $${params.length})`);
  }
  if (f.entityType) {
    params.push(f.entityType);
    conds.push(`a.entity_type = $${params.length}`);
  }
  if (f.actorRole) {
    params.push(f.actorRole);
    conds.push(`a.actor_role = $${params.length}`);
  }
  params.push(Math.min(f.limit ?? 200, 1000));
  return q.query<{ id: string; action: string; entity_type: string; entity_id: string | null; actor_role: string | null; actor_name: string | null; before_data: unknown; after_data: unknown; metadata: unknown; created_at: Date }>(
    `select a.id, a.action, a.entity_type, a.entity_id, a.actor_role, p.full_name as actor_name, a.before_data, a.after_data, a.metadata, a.created_at
       from audit_logs a left join profiles p on p.id = a.actor_id
      ${conds.length ? `where ${conds.join(" and ")}` : ""}
      order by a.created_at desc limit $${params.length}`,
    params,
  );
}

export async function auditEntityTypes(q: Queryable) {
  return (await q.query<{ entity_type: string }>(`select distinct entity_type from audit_logs order by 1`)).map((r) => r.entity_type);
}
