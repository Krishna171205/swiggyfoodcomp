import type { Db, Queryable } from "../db";
import { hashPassword, demoPassword } from "../auth/password";
import { CAMPUS, EXTRA_STUDENTS, LOCATIONS, OTHER_APPLICATIONS, OUTLETS, PENDING_APPLICATION, PEOPLE, ZONES, type SeedItem, type SeedOutlet } from "./data";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { addMinutes, ceilToInterval, istDate, istParts } from "@/lib/time";
import { round2 } from "@/lib/money";
import { computeTotals, coinsEarned, lineTotal, partnerEarnings, unitPrice } from "@/lib/pricing";
import { mapDistanceMetres } from "@/lib/delivery-state";
import { newOrderNumber, newOtp, newPickupToken, newShortCode } from "@/lib/codes";
import { createHash } from "node:crypto";

/**
 * Demo data generator. Deterministic (seeded PRNG) apart from being
 * anchored to "now", so live orders are always minutes away when the demo
 * starts. Re-run from /admin/settings → "Reset demo data".
 */

type Row = Record<string, unknown>;

/**
 * Row ids are random, except in a serverless demo (Vercel without DATABASE_URL).
 * There every instance seeds its own PGlite copy, so ids come from a fixed
 * sequence instead: the copies match, and a session or link made on one
 * instance is valid on the others. `seed()` restarts the sequence.
 */
let stableIdSeq: number | null = null;
export const stableSeedIds = () => Boolean(process.env.VERCEL) && !process.env.DATABASE_URL;
const uuid = () => {
  if (stableIdSeq === null) return crypto.randomUUID();
  const h = createHash("sha256").update(`grabbit-demo-seed:${stableIdSeq++}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function insertRows(q: Queryable, table: string, rows: Row[], chunk = 150) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const params: unknown[] = [];
    const values = part
      .map((r) => "(" + cols.map((c) => {
        params.push(r[c] === undefined ? null : r[c]);
        return `$${params.length}`;
      }).join(",") + ")")
      .join(",");
    await q.query(`insert into ${table} (${cols.join(",")}) values ${values}`, params);
  }
}

export type CreateAuthUser = (email: string, password: string, meta: Record<string, unknown>) => Promise<string>;

/** Local demo auth: users live in the auth.users shim with scrypt hashes. */
export function localAuthUserFactory(q: Queryable, opts: { reuse?: boolean } = {}): CreateAuthUser {
  let hashed: string | null = null;
  return async (email, password, meta) => {
    // One hash for the shared demo password keeps seeding fast.
    hashed ??= await hashPassword(password);
    // Take the id first, even when reusing, so stable sequences stay aligned.
    const id = uuid();
    if (opts.reuse) {
      // Keep existing ids so signed-in demo sessions survive a reset.
      const found = await q.one<{ id: string }>(`select id from auth.users where lower(email) = lower($1)`, [email]);
      if (found) {
        await q.query(`update auth.users set encrypted_password = $2, raw_user_meta_data = $3::jsonb where id = $1`, [found.id, hashed, JSON.stringify(meta)]);
        return found.id;
      }
    }
    await q.query(`insert into auth.users(id, email, encrypted_password, raw_user_meta_data) values ($1, $2, $3, $4::jsonb)`, [id, email, hashed, JSON.stringify(meta)]);
    return id;
  };
}

export async function seedIfEmpty(db: Db) {
  const r = await db.one<{ c: number }>(`select count(*)::int as c from public.campuses`);
  if (r && r.c > 0) return false;
  await seed(db);
  return true;
}

const PUBLIC_TABLES = [
  "poll_votes", "poll_options", "campus_polls", "favourite_items", "favourite_outlets", "support_tickets", "notifications", "audit_logs",
  "platform_settings", "rewards_transactions", "subscriptions", "delivery_tokens", "delivery_status_history", "delivery_assignments",
  "delivery_partners", "promotion_redemptions", "refunds", "payments", "pickup_tokens", "order_status_history", "order_item_addons",
  "order_items", "orders", "pickup_slots", "cart_items", "carts", "promotions", "menu_item_addons", "menu_item_variants", "menu_items",
  "menu_categories", "outlet_staff", "outlet_hours", "outlets", "merchants", "user_addresses", "profiles", "campus_locations",
  "delivery_zones", "campuses",
];

/**
 * Wipe every public table and re-seed. With keepAuthUsers, demo identities
 * keep their ids (so open sessions stay valid); in local mode identities
 * without a profile afterwards (people who registered during the demo) are
 * removed.
 */
export async function resetDemoData(db: Db, opts: { createAuthUser?: CreateAuthUser; keepAuthUsers?: boolean } = {}) {
  await db.exec(`truncate table ${PUBLIC_TABLES.map((t) => `public.${t}`).join(", ")} cascade`);
  if (db.kind === "pglite" && !opts.keepAuthUsers) await db.exec(`truncate table auth.users cascade`);
  await seed(db, { ...opts, reuseAuthUsers: opts.keepAuthUsers });
  if (db.kind === "pglite" && opts.keepAuthUsers) await db.exec(`delete from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)`);
}

export async function seed(db: Db, opts: { now?: Date; createAuthUser?: CreateAuthUser; reuseAuthUsers?: boolean; log?: (m: string) => void } = {}) {
  const now = opts.now ?? new Date();
  const log = opts.log ?? (() => {});
  stableIdSeq = stableSeedIds() ? 0 : null;
  await db.tx(async (q) => {
    const rnd = mulberry32(20261222);
    const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rnd() * arr.length)];
    const between = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
    const createAuthUser = opts.createAuthUser ?? localAuthUserFactory(q, { reuse: opts.reuseAuthUsers });
    const password = demoPassword();

    // ---------------- settings ----------------
    await insertRows(q, "platform_settings", Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value: JSON.stringify(value) })));

    // ---------------- campus ----------------
    const campusId = uuid();
    await insertRows(q, "campuses", [{ id: campusId, ...CAMPUS, service_fee: 5, opens_at: "07:00", closes_at: "23:59", boundary: JSON.stringify({ note: "Illustrative sample boundary", points: [[0, 0], [100, 0], [100, 100], [0, 100]] }) }]);
    const zoneId: Record<string, string> = {};
    await insertRows(q, "delivery_zones", ZONES.map((z) => {
      zoneId[z.key] = uuid();
      return { id: zoneId[z.key], campus_id: campusId, name: z.name, description: z.description, delivery_fee: z.delivery_fee, eta_minutes: z.eta_minutes, max_distance_m: z.max_distance_m };
    }));
    const loc: Record<string, { id: string; x: number; y: number; zone: string; name: string }> = {};
    await insertRows(q, "campus_locations", LOCATIONS.map((l) => {
      loc[l.key] = { id: uuid(), x: l.x, y: l.y, zone: l.zone, name: l.name };
      return { id: loc[l.key].id, campus_id: campusId, zone_id: zoneId[l.zone], name: l.name, kind: l.kind, description: l.description ?? null, map_x: l.x, map_y: l.y, is_pickup_point: Boolean(l.pickup), is_delivery_point: l.delivery !== false };
    }));
    log("campus ready");

    // ---------------- people ----------------
    const person: Record<string, string> = {};
    const profiles: Row[] = [];
    for (const [key, p] of Object.entries(PEOPLE)) {
      const id = await createAuthUser(p.email, password, { full_name: p.full_name });
      person[key] = id;
      profiles.push({ id, email: p.email, full_name: p.full_name, role: p.role, phone: p.phone, student_id: "student_id" in p ? p.student_id : null, campus_id: campusId, created_at: addMinutes(now, -60 * 24 * between(40, 120)) });
    }
    const students: string[] = [person.student];
    for (const [i, [name, sid]] of EXTRA_STUDENTS.entries()) {
      const email = `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@grabbit.demo`;
      const id = await createAuthUser(email, password, { full_name: name });
      students.push(id);
      profiles.push({ id, email, full_name: name, role: "student", phone: `+91 9${String(810000000 + i * 7919).slice(0, 9)}`, student_id: sid, campus_id: campusId, created_at: addMinutes(now, -60 * 24 * between(5, 200)) });
    }
    await insertRows(q, "profiles", profiles);

    await insertRows(q, "user_addresses", [
      { user_id: person.student, location_id: loc.hostel_b.id, label: "Hostel", note: "Room 214, ask at the common room desk", is_default: true },
      { user_id: person.student, location_id: loc.ab3.id, label: "Classes", note: "Lab 3, second floor", is_default: false },
      { user_id: person.student, location_id: loc.library.id, label: "Library", note: "Reading hall entrance", is_default: false },
    ]);

    // ---------------- merchants, outlets, menus ----------------
    const merchantId: Record<string, string> = {};
    const merchantRows: Row[] = [];
    for (const ownerKey of ["merchant", "merchant2", "merchant3", "merchant4"] as const) {
      merchantId[ownerKey] = uuid();
      const p = PEOPLE[ownerKey];
      const firstOutlet = OUTLETS.find((o) => o.owner === ownerKey)!;
      merchantRows.push({
        id: merchantId[ownerKey], owner_id: person[ownerKey], business_name: `${firstOutlet.name.split(" ")[0]} Foods (sample)`, contact_name: p.full_name,
        email: p.email, phone: p.phone, campus_id: campusId, business_category: firstOutlet.cuisines[0], proposed_location: loc[firstOutlet.location].name,
        operating_hours: `${firstOutlet.hours.opens}–${firstOutlet.hours.closes}`, fulfilment_methods: ["pickup", "delivery"], status: "approved",
        commission_rate: ownerKey === "merchant" ? 10 : 12, reviewed_by: person.admin, reviewed_at: addMinutes(now, -60 * 24 * 60), created_at: addMinutes(now, -60 * 24 * 75),
      });
    }
    // pending + other applications
    const pendingMerchantId = uuid();
    merchantRows.push({
      id: pendingMerchantId, owner_id: person.chaat, business_name: PENDING_APPLICATION.business_name, contact_name: PENDING_APPLICATION.contact_name,
      email: PEOPLE.chaat.email, phone: PENDING_APPLICATION.phone, campus_id: campusId, business_category: PENDING_APPLICATION.business_category,
      proposed_location: PENDING_APPLICATION.proposed_location, operating_hours: PENDING_APPLICATION.operating_hours, fulfilment_methods: PENDING_APPLICATION.fulfilment_methods,
      status: "pending", commission_rate: 12, created_at: addMinutes(now, -60 * 26),
    });
    for (const a of OTHER_APPLICATIONS) {
      merchantRows.push({
        id: uuid(), owner_id: person[a.owner], business_name: a.business_name, contact_name: a.contact_name, email: PEOPLE[a.owner].email, phone: a.phone,
        campus_id: campusId, business_category: a.business_category, proposed_location: a.proposed_location, operating_hours: a.operating_hours,
        fulfilment_methods: a.fulfilment_methods, status: a.status, commission_rate: 12, rejection_reason: "rejection_reason" in a ? a.rejection_reason : null,
        reviewed_by: a.status === "rejected" ? person.admin : null, reviewed_at: a.status === "rejected" ? addMinutes(now, -60 * 50) : null,
        created_at: addMinutes(now, -60 * (a.status === "rejected" ? 80 : 7)),
      });
    }
    await insertRows(q, "merchants", merchantRows);

    interface ItemRec { id: string; outletId: string; s: SeedItem; variants: { id: string; name: string; price: number; isDefault: boolean }[]; addons: { id: string; name: string; price: number }[] }
    const items: Record<string, ItemRec[]> = {};
    const outletRec: Record<string, { id: string; o: SeedOutlet }> = {};
    const outletRows: Row[] = [], hoursRows: Row[] = [], staffRows: Row[] = [], catRows: Row[] = [], itemRows: Row[] = [], varRows: Row[] = [], addRows: Row[] = [];

    const addOutlet = (o: SeedOutlet | (typeof PENDING_APPLICATION)["outlet"], ownerKey: string, mId: string, status: string, extra: Partial<SeedOutlet> = {}) => {
      const id = uuid();
      const full = { ...(o as SeedOutlet), ...extra };
      const cfg = full.config ?? { avg_prep_minutes: 6, slot_interval_minutes: 10, max_orders_per_slot: 6, max_concurrent_preparing: 4, min_order_value: 0, packaging_fee: 5, supports_delivery: false, accepts_cash: true, batch_window_minutes: 10 };
      outletRows.push({
        id, merchant_id: mId, campus_id: campusId, location_id: loc[full.location].id, slug: full.slug, name: full.name, tagline: full.tagline, description: full.description,
        cuisines: full.cuisines, banner_url: full.banner, brand_color: full.color, rating: full.rating ?? 4.0, rating_count: full.ratingCount ?? 0, status,
        is_accepting_orders: !full.paused, closure_note: full.paused ?? null, is_featured: Boolean(full.featured), supports_pickup: true, ...cfg,
      });
      const h = full.hours ?? { opens: "11:00", closes: "20:00" };
      for (let d = 1; d <= 7; d++) hoursRows.push({ outlet_id: id, day_of_week: d, opens: h.opens, closes: h.closes, is_closed: false });
      staffRows.push({ outlet_id: id, profile_id: person[ownerKey], staff_role: "owner" });
      const cats = full.categories ?? [{ name: "Menu", items: (o as (typeof PENDING_APPLICATION)["outlet"]).items as SeedItem[] }];
      items[full.slug] = [];
      cats.forEach((c, ci) => {
        const catId = uuid();
        catRows.push({ id: catId, outlet_id: id, name: c.name, sort_order: ci });
        c.items.forEach((it, ii) => {
          const itemId = uuid();
          const rec: ItemRec = { id: itemId, outletId: id, s: it, variants: [], addons: [] };
          itemRows.push({
            id: itemId, outlet_id: id, category_id: catId, name: it.name, description: it.description, price: it.price, image_url: it.img, is_veg: it.veg,
            food_category: it.cat, tags: it.tags ?? [], prep_minutes: it.prep, is_available: !it.unavailable, sort_order: ii, rating: it.rating ?? null,
          });
          (it.variants ?? []).forEach((v, vi) => {
            const vid = uuid();
            rec.variants.push({ id: vid, name: v.name, price: v.price, isDefault: Boolean(v.default) });
            varRows.push({ id: vid, item_id: itemId, name: v.name, price: v.price, is_default: Boolean(v.default), sort_order: vi });
          });
          (it.addons ?? []).forEach((a, ai) => {
            const aid = uuid();
            rec.addons.push({ id: aid, name: a.name, price: a.price });
            addRows.push({ id: aid, item_id: itemId, name: a.name, price: a.price, is_veg: a.veg ?? true, sort_order: ai });
          });
          items[full.slug].push(rec);
        });
      });
      outletRec[full.slug] = { id, o: full };
      return id;
    };
    for (const o of OUTLETS) addOutlet(o, o.owner, merchantId[o.owner], "active");
    addOutlet(PENDING_APPLICATION.outlet, "chaat", pendingMerchantId, "pending", { rating: 0, ratingCount: 0 } as Partial<SeedOutlet>);
    await insertRows(q, "outlets", outletRows);
    await insertRows(q, "outlet_hours", hoursRows);
    await insertRows(q, "outlet_staff", staffRows);
    await insertRows(q, "menu_categories", catRows);
    await insertRows(q, "menu_items", itemRows);
    await insertRows(q, "menu_item_variants", varRows);
    await insertRows(q, "menu_item_addons", addRows);
    log("outlets and menus ready");

    // ---------------- promotions ----------------
    const promo: Record<string, string> = {};
    const promoRows: Row[] = [
      { code: "WELCOME50", title: "₹50 off your first campus order", description: "Flat ₹50 off on orders above ₹199.", discount_type: "flat", discount_value: 50, max_discount: null, min_order_value: 199, starts_at: addMinutes(now, -60 * 24 * 60), ends_at: addMinutes(now, 60 * 24 * 60), usage_limit_total: 5000, usage_limit_per_user: 1, campus_id: campusId, outlet_id: null, is_active: true },
      { code: "LUNCH20", title: "20% off lunch", description: "20% off up to ₹60 on orders above ₹149.", discount_type: "percent", discount_value: 20, max_discount: 60, min_order_value: 149, starts_at: addMinutes(now, -60 * 24 * 30), ends_at: addMinutes(now, 60 * 24 * 30), usage_limit_total: 2000, usage_limit_per_user: 5, campus_id: campusId, outlet_id: null, is_active: true },
      { code: "SPICE15", title: "15% off at Spice Route", description: "15% off up to ₹45 at Spice Route Kitchen.", discount_type: "percent", discount_value: 15, max_discount: 45, min_order_value: 0, starts_at: addMinutes(now, -60 * 24 * 10), ends_at: addMinutes(now, 60 * 24 * 20), usage_limit_total: null, usage_limit_per_user: 3, campus_id: campusId, outlet_id: outletRec["spice-route-kitchen"].id, is_active: true },
      { code: "BREWHAPPY", title: "₹30 off coffee runs", description: "Flat ₹30 off at Brew & Bites on ₹120+.", discount_type: "flat", discount_value: 30, max_discount: null, min_order_value: 120, starts_at: addMinutes(now, -60 * 24 * 5), ends_at: addMinutes(now, 60 * 24 * 25), usage_limit_total: 500, usage_limit_per_user: 2, campus_id: campusId, outlet_id: outletRec["brew-and-bites"].id, is_active: true },
      { code: "EXAMWEEK", title: "Exam week fuel", description: "Expired campaign kept for reporting.", discount_type: "percent", discount_value: 25, max_discount: 75, min_order_value: 99, starts_at: addMinutes(now, -60 * 24 * 40), ends_at: addMinutes(now, -60 * 24 * 26), usage_limit_total: 800, usage_limit_per_user: 3, campus_id: campusId, outlet_id: null, is_active: true },
      { code: "MIDNIGHT25", title: "Midnight munchies", description: "Paused campaign.", discount_type: "percent", discount_value: 25, max_discount: 50, min_order_value: 99, starts_at: addMinutes(now, -60 * 24 * 3), ends_at: addMinutes(now, 60 * 24 * 30), usage_limit_total: 300, usage_limit_per_user: 2, campus_id: campusId, outlet_id: outletRec["night-canteen"].id, is_active: false },
    ].map((p) => {
      promo[p.code as string] = uuid();
      return { id: promo[p.code as string], ...p, created_by: person.admin };
    });
    await insertRows(q, "promotions", promoRows);

    // ---------------- delivery partners ----------------
    const partners = ["delivery", "delivery2", "delivery3", "delivery4"] as const;
    await insertRows(q, "delivery_partners", partners.map((k) => ({
      id: person[k], campus_id: campusId, vehicle_type: PEOPLE[k].vehicle, is_online: k !== "delivery4", last_online_at: addMinutes(now, -between(1, 30)),
      rating: [4.9, 4.8, 4.7, 4.6][partners.indexOf(k)],
    })));

    // ---------------- orders ----------------
    const orders: Row[] = [], orderItems: Row[] = [], orderAddons: Row[] = [], history: Row[] = [], payments: Row[] = [], pickupTokens: Row[] = [];
    const deliveryTokens: Row[] = [], assignments: Row[] = [], dHistory: Row[] = [], redemptions: Row[] = [], rewards: Row[] = [], refunds: Row[] = [];
    const slotBookings = new Map<string, { outletId: string; start: Date; count: number; capacity: number }>();

    interface OrderSpec {
      outlet: string;
      student: string;
      status: string;
      fulfilment: "pickup" | "delivery";
      placedAt: Date;
      scheduledFor: Date;
      lines?: { item: ItemRec; qty: number; variant?: number; addons?: number[] }[];
      dropKey?: string;
      payment?: "demo_upi" | "demo_card" | "cash";
      promoCode?: string;
      cancelReason?: string;
      cancelledBy?: string;
      assignment?: { partner: string; status: string; minutesAgo?: number; progress?: number };
      bookSlot?: boolean;
      rating?: number;
      historical?: boolean;
    }

    const studentOrderCount = new Map<string, number>();
    const makeOrder = (s: OrderSpec) => {
      const { o, id: outletId } = outletRec[s.outlet];
      const menu = items[s.outlet].filter((i) => !i.s.unavailable);
      const lines = s.lines ?? Array.from({ length: between(1, 3) }, () => {
        const weighted = menu.flatMap((m) => (m.s.tags?.includes("bestseller") ? [m, m, m] : [m]));
        const item = pick(weighted);
        return { item, qty: rnd() < 0.8 ? 1 : 2, variant: item.variants.length && rnd() < 0.3 ? between(0, item.variants.length - 1) : undefined, addons: item.addons.length && rnd() < 0.25 ? [0] : [] };
      });
      const orderId = uuid();
      let subtotal = 0;
      for (const l of lines) {
        const v = l.variant != null ? l.item.variants[l.variant] : l.item.variants.find((x) => x.isDefault);
        const adds = (l.addons ?? []).map((ai) => l.item.addons[ai]).filter(Boolean);
        const unit = unitPrice(l.item.s.price, v?.price, adds.map((a) => a.price));
        const total = lineTotal(unit, l.qty);
        subtotal += total;
        const oiId = uuid();
        orderItems.push({ id: oiId, order_id: orderId, menu_item_id: l.item.id, item_name: l.item.s.name, variant_name: v?.name ?? null, is_veg: l.item.s.veg, food_category: l.item.s.cat, unit_price: unit, quantity: l.qty, line_total: total, instructions: null });
        for (const a of adds) orderAddons.push({ order_item_id: oiId, addon_id: a.id, name: a.name, price: a.price });
      }
      subtotal = round2(subtotal);
      const drop = s.dropKey ? loc[s.dropKey] : null;
      const zone = drop ? ZONES.find((z) => z.key === drop.zone)! : null;
      let promoDiscount = 0;
      if (s.promoCode) {
        const p = promoRows.find((x) => x.code === s.promoCode)!;
        if (subtotal >= (p.min_order_value as number)) {
          promoDiscount = p.discount_type === "flat" ? (p.discount_value as number) : Math.min((subtotal * (p.discount_value as number)) / 100, (p.max_discount as number) ?? Infinity);
        } else s.promoCode = undefined;
      }
      const totals = computeTotals({
        subtotal, packagingFee: o.config.packaging_fee, serviceFee: 5, deliveryFee: zone?.delivery_fee ?? 0, taxRatePct: 5, promoDiscount,
        mealPass: { active: false, pct: 10, maxDiscount: 40 }, coins: { available: 0, use: false, maxRedeemPct: 20 },
      });
      const method = s.payment ?? (rnd() < 0.62 ? "demo_upi" : rnd() < 0.6 || !o.config.accepts_cash ? "demo_card" : "cash");
      const p = s.placedAt;
      const prep = Math.max(...lines.map((l) => l.item.s.prep));
      const at = (mins: number) => addMinutes(p, mins);
      const status = s.status;
      const reached = (st: string) => {
        const order = ["placed", "accepted", "preparing", "ready", "out_for_delivery", "completed"];
        if (status === "cancelled") return false;
        return order.indexOf(status) >= order.indexOf(st);
      };
      // Live orders never carry timestamps from the future.
      const settle = (d: Date) => (s.historical ? d : new Date(Math.min(d.getTime(), now.getTime() - 30_000)));
      const acceptedAt = reached("accepted") ? settle(at(between(1, 3))) : null;
      const preparingAt = reached("preparing") ? settle(new Date(Math.max(acceptedAt!.getTime() + 60_000, s.scheduledFor.getTime() - prep * 60_000 - 2 * 60_000))) : null;
      const readyAt = reached("ready") ? (s.historical ? addMinutes(s.scheduledFor, between(-3, 4)) : new Date(Math.min(now.getTime() - 60_000, addMinutes(preparingAt!, prep).getTime()))) : null;
      const ofdAt = s.fulfilment === "delivery" && reached("out_for_delivery") ? addMinutes(readyAt!, between(2, 6)) : null;
      const completedAt = status === "completed" ? (s.fulfilment === "delivery" ? addMinutes(ofdAt!, (zone?.eta_minutes ?? 12) + between(-3, 5)) : addMinutes(readyAt!, between(1, 12))) : null;
      const cancelledAt = status === "cancelled" ? at(between(1, 8)) : null;
      const paid = method !== "cash" || status === "completed";
      const paymentStatus = status === "cancelled" ? (method === "cash" ? "failed" : "refunded") : paid ? "paid" : "pending";
      const orderNumber = newOrderNumber();
      orders.push({
        id: orderId, order_number: orderNumber, student_id: s.student, outlet_id: outletId, campus_id: campusId, fulfilment: s.fulfilment, status,
        scheduled_for: s.scheduledFor, is_asap: rnd() < 0.5, pickup_location_id: loc[o.location].id, delivery_location_id: drop?.id ?? null,
        delivery_zone_id: drop ? zoneId[drop.zone] : null, delivery_note: drop ? pick(["Call when outside", "Leave at the desk", "Room 214", "Gate 2 side"]) : null,
        estimated_delivery_at: drop ? addMinutes(s.scheduledFor, zone!.eta_minutes) : null, subtotal: totals.subtotal, discount: totals.promoDiscount,
        meal_pass_discount: 0, packaging_fee: totals.packagingFee, service_fee: totals.serviceFee, delivery_fee: totals.deliveryFee, tax: totals.tax,
        coins_redeemed: 0, total: totals.total, promotion_id: s.promoCode ? promo[s.promoCode] : null, payment_method: method, payment_status: paymentStatus,
        special_instructions: rnd() < 0.15 ? pick(["Less spicy please", "No onion", "Extra chutney", "Pack cutlery"]) : null, idempotency_key: uuid(),
        cancel_reason: s.cancelReason ?? null, cancelled_by_role: s.cancelledBy ?? null, placed_at: p, accepted_at: acceptedAt, preparing_at: preparingAt,
        ready_at: readyAt, out_for_delivery_at: ofdAt, completed_at: completedAt, cancelled_at: cancelledAt, rating: s.rating ?? null,
        review: s.rating && s.rating >= 4 && rnd() < 0.3 ? pick(["Ready exactly at my slot!", "Hot and fresh, loved it", "Skipped the queue completely", "Perfect between lectures"]) : null,
        is_seed: true, created_at: p,
      });
      // status history
      const hist: [string | null, string, Date | null, string][] = [
        [null, "placed", p, "student"],
        ["placed", "accepted", acceptedAt, "merchant"],
        ["accepted", "preparing", preparingAt, "merchant"],
        ["preparing", "ready", readyAt, "merchant"],
        ["ready", "out_for_delivery", ofdAt, "merchant"],
        [s.fulfilment === "delivery" ? "out_for_delivery" : "ready", "completed", completedAt, s.fulfilment === "delivery" ? "delivery_partner" : "merchant"],
      ];
      for (const [from, to, when, role] of hist) if (when) history.push({ order_id: orderId, from_status: from, to_status: to, actor_role: role, note: to === "completed" ? (s.fulfilment === "delivery" ? "Delivery OTP verified" : "Pickup QR verified") : null, created_at: when });
      if (cancelledAt) {
        const before = acceptedAt ? "accepted" : "placed";
        history.push({ order_id: orderId, from_status: before, to_status: "cancelled", actor_role: s.cancelledBy, note: s.cancelReason, created_at: cancelledAt });
      }
      // payment
      const payId = uuid();
      payments.push({ id: payId, order_id: orderId, method, provider: "demo_simulated", status: paymentStatus === "paid" ? "succeeded" : paymentStatus === "refunded" ? "refunded" : paymentStatus === "failed" ? "failed" : "pending", amount: totals.total, reference: `DEMO-${orderNumber}`, created_at: p });
      if (paymentStatus === "refunded") refunds.push({ order_id: orderId, payment_id: payId, amount: totals.total, reason: s.cancelReason ?? "Order cancelled", status: "processed", note: "Simulated refund (demo)", created_at: cancelledAt, processed_at: cancelledAt });
      // tokens
      pickupTokens.push({ order_id: orderId, token: newPickupToken(), short_code: newShortCode(), status: status === "completed" || reached("out_for_delivery") ? "used" : status === "cancelled" ? "revoked" : "active", used_at: status === "completed" && s.fulfilment === "pickup" ? completedAt : ofdAt });
      if (s.fulfilment === "delivery") deliveryTokens.push({ order_id: orderId, code: newOtp(), verified_at: status === "completed" ? completedAt : null });
      if (s.promoCode) redemptions.push({ promotion_id: promo[s.promoCode], order_id: orderId, user_id: s.student, discount_amount: totals.promoDiscount, status: status === "cancelled" ? "reversed" : "applied", created_at: p });
      if (status === "completed") {
        const coins = coinsEarned(totals.subtotal - totals.promoDiscount, 5);
        if (coins > 0) rewards.push({ user_id: s.student, order_id: orderId, kind: "earn", coins, description: `Earned on ${orderNumber}`, created_at: completedAt });
      }
      // delivery assignment
      if (s.fulfilment === "delivery" && (s.assignment || status === "completed")) {
        const a = s.assignment ?? { partner: pick(partners), status: "delivered" };
        const aid = uuid();
        const pickupLoc = loc[o.location];
        const dist = mapDistanceMetres(pickupLoc, drop!);
        const steps = ["assigned", "accepted", "at_merchant", "picked_up", "en_route", "at_customer", "delivered"];
        const upto = steps.indexOf(a.status);
        const base = s.historical ? addMinutes(readyAt!, -between(4, 8)) : addMinutes(now, -(a.minutesAgo ?? 6));
        const tAt = (i: number) => {
          if (s.historical) return [base, addMinutes(base, 1), addMinutes(base, 4), ofdAt, addMinutes(ofdAt!, 1), addMinutes(completedAt!, -1), completedAt][i];
          return addMinutes(base, i * 2);
        };
        const row: Row = {
          id: aid, order_id: orderId, partner_id: person[a.partner], status: a.status, source: rnd() < 0.5 ? "self_accept" : "admin", assigned_by: person.admin,
          earnings: partnerEarnings(25, zone!.delivery_fee, dist), distance_m: dist, sim_progress: a.progress ?? (a.status === "delivered" ? 100 : 0),
          assigned_at: tAt(0), accepted_at: upto >= 1 ? tAt(1) : null, at_merchant_at: upto >= 2 ? tAt(2) : null, picked_up_at: upto >= 3 ? tAt(3) : null,
          en_route_at: upto >= 4 ? tAt(4) : null, at_customer_at: upto >= 5 ? tAt(5) : null, delivered_at: upto >= 6 ? tAt(6) : null, ended_at: a.status === "delivered" ? tAt(6) : null,
          created_at: tAt(0),
        };
        assignments.push(row);
        for (let i = 0; i <= upto; i++) dHistory.push({ assignment_id: aid, order_id: orderId, from_status: i ? steps[i - 1] : null, to_status: steps[i], actor_role: i === 3 ? "merchant" : i === 0 ? "admin" : "delivery_partner", note: i === 6 ? "OTP verified" : i === 3 ? "Handoff code verified at counter" : null, created_at: tAt(i) });
      }
      if (s.bookSlot) {
        const key = `${outletId}|${s.scheduledFor.toISOString()}`;
        const cur = slotBookings.get(key) ?? { outletId, start: s.scheduledFor, count: 0, capacity: o.config.max_orders_per_slot };
        cur.count++;
        slotBookings.set(key, cur);
      }
      studentOrderCount.set(s.student, (studentOrderCount.get(s.student) ?? 0) + 1);
      return orderId;
    };

    // ---- 30 days of history ----
    const hourWeights: [number, number][] = [[8, 2], [9, 3], [10, 3], [11, 5], [12, 9], [13, 10], [14, 6], [15, 4], [16, 5], [17, 6], [18, 6], [19, 8], [20, 8], [21, 6], [22, 4]];
    const totalW = hourWeights.reduce((a, [, w]) => a + w, 0);
    const pickHour = () => {
      let r = rnd() * totalW;
      for (const [h, w] of hourWeights) if ((r -= w) <= 0) return h;
      return 13;
    };
    const activeOutlets = OUTLETS.filter((o) => o.key !== "night");
    const popularity: Record<string, number> = { spice: 1.3, dakshin: 1.2, wok: 0.9, stack: 1.1, slice: 0.7, brew: 1.25, green: 0.6 };
    const cancelReasons: [string, string][] = [["Item out of stock", "merchant"], ["Changed my plans", "student"], ["Kitchen at capacity", "merchant"], ["Ordered by mistake", "student"], ["Duplicate order", "admin"]];
    const nowP = istParts(now);
    for (let d = 30; d >= 0; d--) {
      const day = istDate(nowP.year, nowP.month, nowP.day - d);
      const dow = istParts(day).isoDow;
      const dayFactor = dow >= 6 ? 0.6 : 1 + (d < 7 ? 0.15 : 0); // growth in the last week
      for (const o of activeOutlets) {
        const n = Math.round((2.2 + rnd() * 2.2) * popularity[o.key] * dayFactor);
        for (let k = 0; k < n; k++) {
          const hour = pickHour();
          const placedAt = addMinutes(day, hour * 60 + between(0, 59));
          if (placedAt.getTime() > now.getTime() - 100 * 60_000) continue; // keep "today" history settled
          const prep = o.config.avg_prep_minutes;
          const scheduledFor = ceilToInterval(addMinutes(placedAt, prep + between(5, 30)), o.config.slot_interval_minutes);
          const delivery = o.config.supports_delivery && rnd() < 0.3;
          const cancelled = rnd() < 0.08;
          const [reason, by] = pick(cancelReasons);
          const student = rnd() < 0.05 ? person.student : pick(students.slice(1));
          makeOrder({
            outlet: o.slug, student, status: cancelled ? "cancelled" : "completed", fulfilment: delivery ? "delivery" : "pickup", placedAt, scheduledFor,
            dropKey: delivery ? pick(["hostel_a", "hostel_b", "hostel_c", "ab1", "ab6", "admin", "gate", "oat"]) : undefined,
            promoCode: rnd() < 0.14 ? pick(["LUNCH20", "WELCOME50", "SPICE15"].filter((c) => c !== "SPICE15" || o.key === "spice")) : d > 26 && rnd() < 0.2 ? "EXAMWEEK" : undefined,
            cancelReason: cancelled ? reason : undefined, cancelledBy: cancelled ? by : undefined, rating: !cancelled && rnd() < 0.55 ? (rnd() < 0.7 ? 5 : rnd() < 0.7 ? 4 : 3) : undefined,
            historical: true,
          });
        }
      }
    }
    // Make sure the demo student has a real order history to show.
    for (let i = 0; i < 6; i++) {
      const o = pick(activeOutlets.filter((x) => ["spice", "brew", "dakshin", "stack"].includes(x.key)));
      const placedAt = addMinutes(istDate(nowP.year, nowP.month, nowP.day - (i * 4 + 2)), 13 * 60 + between(0, 50));
      makeOrder({ outlet: o.slug, student: person.student, status: "completed", fulfilment: i === 2 ? "delivery" : "pickup", dropKey: i === 2 ? "hostel_b" : undefined, placedAt, scheduledFor: ceilToInterval(addMinutes(placedAt, 25), o.config.slot_interval_minutes), rating: 5, historical: true });
    }
    log(`history: ${orders.length} orders`);

    // ---- live orders (anchored to now) ----
    const S = (slug: string) => outletRec[slug].o;
    const slot = (slug: string, offset: number) => ceilToInterval(addMinutes(now, offset), S(slug).config.slot_interval_minutes);
    const item = (slug: string, name: string) => items[slug].find((i) => i.s.name === name)!;
    const others = students.slice(1);
    const live: OrderSpec[] = [
      // Spice Route Kitchen — the demo merchant's busy lunch board
      { outlet: "spice-route-kitchen", student: others[0], status: "placed", fulfilment: "pickup", placedAt: addMinutes(now, -2), scheduledFor: slot("spice-route-kitchen", 25), lines: [{ item: item("spice-route-kitchen", "Deluxe Veg Thali"), qty: 1, addons: [1] }], payment: "demo_upi", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[1], status: "placed", fulfilment: "delivery", dropKey: "hostel_c", placedAt: addMinutes(now, -1), scheduledFor: slot("spice-route-kitchen", 35), lines: [{ item: item("spice-route-kitchen", "Butter Chicken + Naan"), qty: 1 }, { item: item("spice-route-kitchen", "Chicken Dum Biryani"), qty: 1 }], payment: "demo_card", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[2], status: "accepted", fulfilment: "pickup", placedAt: addMinutes(now, -6), scheduledFor: slot("spice-route-kitchen", 35), lines: [{ item: item("spice-route-kitchen", "Paneer Butter Masala + 2 Naan"), qty: 2 }], payment: "cash", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[3], status: "accepted", fulfilment: "pickup", placedAt: addMinutes(now, -9), scheduledFor: slot("spice-route-kitchen", 55), lines: [{ item: item("spice-route-kitchen", "Veg Dum Biryani"), qty: 1, variant: 1 }], payment: "demo_upi", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[4], status: "accepted", fulfilment: "delivery", dropKey: "ab1", placedAt: addMinutes(now, -8), scheduledFor: slot("spice-route-kitchen", 55), lines: [{ item: item("spice-route-kitchen", "Rajma Chawal Mini Meal"), qty: 2 }], payment: "demo_upi", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[5], status: "preparing", fulfilment: "pickup", placedAt: addMinutes(now, -16), scheduledFor: slot("spice-route-kitchen", 12), lines: [{ item: item("spice-route-kitchen", "Chicken Tikka"), qty: 1 }, { item: item("spice-route-kitchen", "Dal Makhani & Jeera Rice"), qty: 1 }], payment: "demo_upi", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[6], status: "preparing", fulfilment: "pickup", placedAt: addMinutes(now, -30), scheduledFor: addMinutes(slot("spice-route-kitchen", 0), -10), lines: [{ item: item("spice-route-kitchen", "Hyderabadi Biryani Feast"), qty: 1 }], payment: "demo_card", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[7], status: "ready", fulfilment: "pickup", placedAt: addMinutes(now, -24), scheduledFor: addMinutes(slot("spice-route-kitchen", 0), -10), lines: [{ item: item("spice-route-kitchen", "Deluxe Veg Thali"), qty: 2 }], payment: "demo_upi", bookSlot: true },
      { outlet: "spice-route-kitchen", student: others[8], status: "ready", fulfilment: "delivery", dropKey: "hostel_b", placedAt: addMinutes(now, -22), scheduledFor: slot("spice-route-kitchen", 0), lines: [{ item: item("spice-route-kitchen", "Chicken Dum Biryani"), qty: 1, variant: 1, addons: [0] }], payment: "demo_upi", bookSlot: true },
      // Brew & Bites — three compatible orders for Batch Kitchen
      { outlet: "brew-and-bites", student: others[9], status: "accepted", fulfilment: "pickup", placedAt: addMinutes(now, -5), scheduledFor: slot("brew-and-bites", 15), lines: [{ item: item("brew-and-bites", "Cappuccino"), qty: 2 }, { item: item("brew-and-bites", "Walnut Brownie"), qty: 1 }], payment: "demo_upi", bookSlot: true },
      { outlet: "brew-and-bites", student: others[10], status: "accepted", fulfilment: "pickup", placedAt: addMinutes(now, -4), scheduledFor: slot("brew-and-bites", 20), lines: [{ item: item("brew-and-bites", "Cappuccino"), qty: 1 }, { item: item("brew-and-bites", "Iced Mocha"), qty: 1 }], payment: "demo_card", bookSlot: true },
      { outlet: "brew-and-bites", student: others[11], status: "accepted", fulfilment: "delivery", dropKey: "admin", placedAt: addMinutes(now, -3), scheduledFor: slot("brew-and-bites", 20), lines: [{ item: item("brew-and-bites", "Iced Mocha"), qty: 2 }, { item: item("brew-and-bites", "Grilled Veg Sandwich"), qty: 1 }], payment: "demo_upi", bookSlot: true },
      { outlet: "brew-and-bites", student: others[0], status: "placed", fulfilment: "pickup", placedAt: addMinutes(now, -1), scheduledFor: slot("brew-and-bites", 30), lines: [{ item: item("brew-and-bites", "Café Latte"), qty: 1 }, { item: item("brew-and-bites", "Classic Tiramisu"), qty: 1 }], payment: "demo_upi", bookSlot: true },
      // Elsewhere on campus
      { outlet: "dakshin-express", student: others[1], status: "preparing", fulfilment: "delivery", dropKey: "hostel_c", placedAt: addMinutes(now, -9), scheduledFor: slot("dakshin-express", 8), lines: [{ item: item("dakshin-express", "Masala Dosa"), qty: 2 }, { item: item("dakshin-express", "Filter Coffee"), qty: 2 }], payment: "demo_upi", bookSlot: true },
      { outlet: "dakshin-express", student: others[2], status: "accepted", fulfilment: "pickup", placedAt: addMinutes(now, -3), scheduledFor: slot("dakshin-express", 15), payment: "cash", bookSlot: true },
      { outlet: "wok-this-way", student: others[3], status: "out_for_delivery", fulfilment: "delivery", dropKey: "hostel_b", placedAt: addMinutes(now, -28), scheduledFor: slot("wok-this-way", -8), lines: [{ item: item("wok-this-way", "Chilli Chicken Dry"), qty: 1 }, { item: item("wok-this-way", "Veg Fried Rice"), qty: 1 }], payment: "demo_card", assignment: { partner: "delivery2", status: "en_route", minutesAgo: 10, progress: 40 }, bookSlot: true },
      { outlet: "wok-this-way", student: others[4], status: "placed", fulfilment: "pickup", placedAt: addMinutes(now, -1), scheduledFor: slot("wok-this-way", 25), payment: "demo_upi", bookSlot: true },
      { outlet: "stack-and-bun", student: others[5], status: "ready", fulfilment: "delivery", dropKey: "hostel_c", placedAt: addMinutes(now, -18), scheduledFor: slot("stack-and-bun", 0), lines: [{ item: item("stack-and-bun", "Double Smash Burger"), qty: 1 }, { item: item("stack-and-bun", "Peri Peri Fries"), qty: 1 }], payment: "demo_upi", assignment: { partner: "delivery3", status: "at_merchant", minutesAgo: 5 }, bookSlot: true },
      { outlet: "stack-and-bun", student: others[6], status: "preparing", fulfilment: "pickup", placedAt: addMinutes(now, -7), scheduledFor: slot("stack-and-bun", 10), payment: "demo_card", bookSlot: true },
      { outlet: "green-bowl-co", student: others[7], status: "accepted", fulfilment: "pickup", placedAt: addMinutes(now, -4), scheduledFor: slot("green-bowl-co", 20), payment: "demo_upi", bookSlot: true },
    ];
    for (const spec of live) makeOrder(spec);

    // ---- persist orders ----
    await insertRows(q, "orders", orders);
    await insertRows(q, "order_items", orderItems);
    await insertRows(q, "order_item_addons", orderAddons);
    await insertRows(q, "order_status_history", history, 300);
    await insertRows(q, "payments", payments);
    await insertRows(q, "refunds", refunds);
    await insertRows(q, "pickup_tokens", pickupTokens);
    await insertRows(q, "delivery_tokens", deliveryTokens);
    await insertRows(q, "delivery_assignments", assignments);
    await insertRows(q, "delivery_status_history", dHistory, 300);
    await insertRows(q, "promotion_redemptions", redemptions);
    log(`persisted ${orders.length} orders`);

    // ---- Smart Slot bookings for live orders (+ a blocked and a reduced slot at Spice Route) ----
    const spiceId = outletRec["spice-route-kitchen"].id;
    const reducedKey = `${spiceId}|${slot("spice-route-kitchen", 55).toISOString()}`;
    const reduced = slotBookings.get(reducedKey);
    if (reduced) reduced.capacity = Math.max(reduced.count, 2);
    const slotRows: Row[] = [...slotBookings.values()].map((b) => ({ id: uuid(), outlet_id: b.outletId, slot_start: b.start, capacity: Math.max(b.capacity, b.count), booked_count: b.count, is_blocked: false }));
    slotRows.push({ id: uuid(), outlet_id: spiceId, slot_start: slot("spice-route-kitchen", 45), capacity: S("spice-route-kitchen").config.max_orders_per_slot, booked_count: 0, is_blocked: true });
    await insertRows(q, "pickup_slots", slotRows);
    // link live orders to their slot rows
    await q.query(`update orders o set slot_id = s.id from pickup_slots s where s.outlet_id = o.outlet_id and s.slot_start = o.scheduled_for and o.status in ('placed','accepted','preparing','ready','out_for_delivery')`);

    // ---------------- rewards, Meal Pass ----------------
    rewards.push({ user_id: person.student, order_id: null, kind: "bonus", coins: 100, description: "Welcome bonus — Grabbit Campus beta", created_at: addMinutes(now, -60 * 24 * 35) });
    await insertRows(q, "rewards_transactions", rewards);
    await insertRows(q, "subscriptions", [
      { user_id: others[0], plan: "meal_pass_monthly", status: "active", price: 99, started_at: addMinutes(now, -60 * 24 * 12), renews_at: addMinutes(now, 60 * 24 * 18) },
      { user_id: others[3], plan: "meal_pass_monthly", status: "active", price: 99, started_at: addMinutes(now, -60 * 24 * 3), renews_at: addMinutes(now, 60 * 24 * 27) },
      { user_id: others[5], plan: "meal_pass_monthly", status: "cancelled", price: 99, started_at: addMinutes(now, -60 * 24 * 50), renews_at: addMinutes(now, -60 * 24 * 20), cancelled_at: addMinutes(now, -60 * 24 * 21) },
    ]);

    // ---------------- favourites, polls ----------------
    await insertRows(q, "favourite_outlets", [
      { user_id: person.student, outlet_id: outletRec["spice-route-kitchen"].id },
      { user_id: person.student, outlet_id: outletRec["brew-and-bites"].id },
    ]);
    await insertRows(q, "favourite_items", [
      { user_id: person.student, menu_item_id: item("spice-route-kitchen", "Paneer Butter Masala + 2 Naan").id },
      { user_id: person.student, menu_item_id: item("brew-and-bites", "Iced Mocha").id },
    ]);
    const polls = [
      { q: "What should the Central Food Court add next?", options: ["Shawarma & rolls", "Waffles & crêpes", "Chole bhature", "Korean corn dogs"], votes: [31, 24, 38, 19] },
      { q: "Your go-to exam-night snack?", options: ["Masala Maggi", "Cold coffee", "Fries", "Samosa & chai"], votes: [44, 29, 17, 23] },
    ];
    const pollRows: Row[] = [], optRows: Row[] = [], voteRows: Row[] = [];
    for (const p of polls) {
      const pid = uuid();
      pollRows.push({ id: pid, campus_id: campusId, question: p.q, is_active: true, ends_at: addMinutes(now, 60 * 24 * 7) });
      const voters = [...others];
      p.options.forEach((label, i) => {
        const oid = uuid();
        optRows.push({ id: oid, poll_id: pid, label, sort_order: i });
        // a few real votes from demo students (counts above are shown as "simulated" baseline)
        const v = voters.shift();
        if (v) voteRows.push({ poll_id: pid, option_id: oid, user_id: v });
      });
    }
    await insertRows(q, "campus_polls", pollRows);
    await insertRows(q, "poll_options", optRows);
    await insertRows(q, "poll_votes", voteRows);

    // ---------------- notifications ----------------
    const firstLive = orders.find((o) => o.status === "placed" && o.outlet_id === spiceId)!;
    await insertRows(q, "notifications", [
      { user_id: person.student, kind: "offer", title: "LUNCH20 is live", body: "20% off lunch across campus, up to ₹60.", link: "/rewards", created_at: addMinutes(now, -90) },
      { user_id: person.student, kind: "system", title: "Welcome to Grabbit Campus", body: "Order ahead, pick a slot, skip the queue. 100 coins added to your wallet.", link: "/rewards", created_at: addMinutes(now, -60 * 24 * 35), read_at: addMinutes(now, -60 * 24 * 35) },
      { user_id: person.merchant, kind: "order_new", title: `New order ${firstLive.order_number}`, body: "Deluxe Veg Thali · pickup", link: "/merchant/orders", order_id: firstLive.id, created_at: addMinutes(now, -2) },
      { user_id: person.admin, kind: "merchant_application", title: "New merchant application", body: `${PENDING_APPLICATION.business_name} applied to sell at DTU.`, link: "/admin/merchants", created_at: addMinutes(now, -60 * 26) },
      { user_id: person.delivery, kind: "delivery_pool", title: "Delivery requests nearby", body: "2 orders are waiting for a partner.", link: "/delivery/assignments", created_at: addMinutes(now, -3) },
    ]);

    // ---------------- audit trail ----------------
    await insertRows(q, "audit_logs", [
      { actor_id: person.admin, actor_role: "admin", action: "merchant.approved", entity_type: "merchant", entity_id: merchantId.merchant, after_data: JSON.stringify({ status: "approved" }), metadata: JSON.stringify({ seed: true }), created_at: addMinutes(now, -60 * 24 * 60) },
      { actor_id: person.admin, actor_role: "admin", action: "merchant.rejected", entity_type: "merchant", entity_id: merchantRows.find((m) => m.business_name === "Juice Junction")!.id as string, after_data: JSON.stringify({ status: "rejected" }), metadata: JSON.stringify({ seed: true }), created_at: addMinutes(now, -60 * 50) },
      { actor_id: person.admin, actor_role: "admin", action: "promotion.created", entity_type: "promotion", entity_id: promo.LUNCH20, after_data: JSON.stringify({ code: "LUNCH20" }), metadata: JSON.stringify({ seed: true }), created_at: addMinutes(now, -60 * 24 * 30) },
      { actor_id: null, actor_role: "system", action: "demo.seeded", entity_type: "platform", entity_id: null, metadata: JSON.stringify({ seed: true, orders: orders.length }), created_at: now },
    ]);
    log("seed complete");
  });
}
