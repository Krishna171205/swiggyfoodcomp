import type { Queryable } from "../db";
import { getSettings } from "./platform";
import { outletOpenState, type DayHours, type OpenState } from "@/lib/slots";
import { istParts, mealOfDay, type Meal } from "@/lib/time";
import type { FoodCategory } from "@/lib/constants";

export interface OutletCard {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  cuisines: string[];
  bannerUrl: string | null;
  brandColor: string;
  rating: number;
  ratingCount: number;
  prepMinutes: number;
  locationName: string | null;
  open: OpenState;
  minPrice: number;
  orders7d: number;
  offer: string | null;
  supportsDelivery: boolean;
  supportsPickup: boolean;
  isFeatured: boolean;
}

export interface ItemCard {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isVeg: boolean;
  foodCategory: FoodCategory;
  tags: string[];
  prepMinutes: number;
  rating: number | null;
  available: boolean;
  outletId: string;
  outletSlug: string;
  outletName: string;
  outletOpen: boolean;
  orders14d: number;
  hasOptions: boolean;
}

type OutletRow = {
  id: string; slug: string; name: string; tagline: string | null; cuisines: string[]; banner_url: string | null; brand_color: string; rating: number;
  rating_count: number; avg_prep_minutes: number; location_name: string | null; status: string; is_accepting_orders: boolean; closed_until: Date | null;
  opens: string | null; closes: string | null; is_closed: boolean | null; min_price: number | null; orders_7d: number; offer: string | null;
  supports_delivery: boolean; supports_pickup: boolean; is_featured: boolean;
};

export async function listOutlets(q: Queryable, campusId: string, now = new Date()): Promise<OutletCard[]> {
  const settings = await getSettings(q);
  const rows = await q.query<OutletRow>(
    `select o.id, o.slug, o.name, o.tagline, o.cuisines, o.banner_url, o.brand_color, o.rating, o.rating_count, o.avg_prep_minutes,
            l.name as location_name, o.status, o.is_accepting_orders, o.closed_until, o.supports_delivery, o.supports_pickup, o.is_featured,
            h.opens::text, h.closes::text, h.is_closed,
            (select min(i.price) from menu_items i where i.outlet_id = o.id and i.archived_at is null) as min_price,
            (select count(*) from orders x where x.outlet_id = o.id and x.status <> 'cancelled' and x.created_at > now() - interval '7 days') as orders_7d,
            (select p.title from promotions p where p.is_active and (p.ends_at is null or p.ends_at > now()) and p.starts_at <= now()
               and (p.outlet_id = o.id or (p.outlet_id is null and (p.campus_id is null or p.campus_id = o.campus_id)))
             order by (p.outlet_id is null), p.discount_value desc limit 1) as offer
       from outlets o
       left join campus_locations l on l.id = o.location_id
       left join outlet_hours h on h.outlet_id = o.id and h.day_of_week = $2
      where o.campus_id = $1 and o.status = 'active'
      order by o.is_featured desc, orders_7d desc`,
    [campusId, istParts(now).isoDow],
  );
  return rows.map((r) => toOutletCard(r, now, settings.demo_relax_hours));
}

function toOutletCard(r: OutletRow, now: Date, relaxHours: boolean): OutletCard {
  const hours: DayHours | null = r.opens ? { opens: r.opens, closes: r.closes!, isClosed: Boolean(r.is_closed) } : null;
  return {
    id: r.id, slug: r.slug, name: r.name, tagline: r.tagline, cuisines: r.cuisines, bannerUrl: r.banner_url, brandColor: r.brand_color,
    rating: r.rating, ratingCount: r.rating_count, prepMinutes: r.avg_prep_minutes, locationName: r.location_name,
    open: outletOpenState({ now, status: r.status, isAcceptingOrders: r.is_accepting_orders, closedUntil: r.closed_until, hours, relaxHours }),
    minPrice: r.min_price ?? 0, orders7d: r.orders_7d, offer: r.offer, supportsDelivery: r.supports_delivery, supportsPickup: r.supports_pickup, isFeatured: r.is_featured,
  };
}

// ---------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------
export interface ItemQuery {
  text?: string;
  category?: string;
  veg?: boolean;
  maxPrice?: number;
  maxPrep?: number;
  minRating?: number;
  availableOnly?: boolean;
  offersOnly?: boolean;
  tag?: string;
  outletIds?: string[];
  sort?: "popularity" | "price_asc" | "prep" | "rating";
  limit?: number;
}

export async function listItems(q: Queryable, campusId: string, f: ItemQuery = {}, now = new Date()): Promise<ItemCard[]> {
  const settings = await getSettings(q);
  const params: unknown[] = [campusId];
  // Items in a section the outlet has hidden are hidden too.
  const where = [`o.campus_id = $1`, `o.status = 'active'`, `i.archived_at is null`, `(i.category_id is null or exists (select 1 from menu_categories mc where mc.id = i.category_id and mc.is_active))`];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replace("?", `$${params.length}`));
  };
  if (f.text) {
    params.push(`%${f.text.trim().toLowerCase()}%`);
    const p = `$${params.length}`;
    where.push(`(lower(i.name) like ${p} or lower(coalesce(i.description,'')) like ${p} or lower(o.name) like ${p} or lower(array_to_string(o.cuisines, ' ')) like ${p} or lower(replace(i.food_category, '_', ' ')) like ${p})`);
  }
  if (f.category) add(`i.food_category = ?`, f.category);
  if (f.veg) where.push(`i.is_veg`);
  if (f.maxPrice) add(`i.price <= ?`, f.maxPrice);
  if (f.maxPrep) add(`i.prep_minutes <= ?`, f.maxPrep);
  if (f.minRating) add(`coalesce(i.rating, 0) >= ?`, f.minRating);
  if (f.availableOnly) where.push(`i.is_available and (i.sold_out_until is null or i.sold_out_until < now()) and o.is_accepting_orders`);
  if (f.tag) add(`? = any(i.tags)`, f.tag);
  if (f.outletIds?.length) add(`i.outlet_id = any(?::uuid[])`, f.outletIds);
  if (f.offersOnly) {
    where.push(`exists (select 1 from promotions p where p.is_active and (p.ends_at is null or p.ends_at > now()) and p.starts_at <= now()
                 and (p.outlet_id = o.id or (p.outlet_id is null and (p.campus_id is null or p.campus_id = o.campus_id))))`);
  }
  const order =
    f.sort === "price_asc" ? "i.price asc" : f.sort === "prep" ? "i.prep_minutes asc, orders_14d desc" : f.sort === "rating" ? "coalesce(i.rating,0) desc, orders_14d desc" : "orders_14d desc, coalesce(i.rating,0) desc";
  params.push(f.limit ?? 60);
  const rows = await q.query<{
    id: string; name: string; description: string | null; price: number; image_url: string | null; is_veg: boolean; food_category: FoodCategory; tags: string[];
    prep_minutes: number; rating: number | null; is_available: boolean; sold_out_until: Date | null; outlet_id: string; slug: string; outlet_name: string;
    is_accepting_orders: boolean; orders_14d: number; has_options: boolean;
  }>(
    `select i.id, i.name, i.description, i.price, i.image_url, i.is_veg, i.food_category, i.tags, i.prep_minutes, i.rating, i.is_available, i.sold_out_until,
            o.id as outlet_id, o.slug, o.name as outlet_name, o.is_accepting_orders and (o.closed_until is null or o.closed_until < now()) as is_accepting_orders,
            coalesce((select sum(oi.quantity) from order_items oi join orders x on x.id = oi.order_id
                       where oi.menu_item_id = i.id and x.status <> 'cancelled' and x.created_at > now() - interval '14 days'), 0) as orders_14d,
            (exists (select 1 from menu_item_variants v where v.item_id = i.id) or exists (select 1 from menu_item_addons a where a.item_id = i.id)) as has_options
       from menu_items i join outlets o on o.id = i.outlet_id
      where ${where.join(" and ")}
      order by ${order}
      limit $${params.length}`,
    params,
  );
  void settings;
  return rows.map((r) => ({
    id: r.id, name: r.name, description: r.description, price: r.price, imageUrl: r.image_url, isVeg: r.is_veg, foodCategory: r.food_category, tags: r.tags,
    prepMinutes: r.prep_minutes, rating: r.rating, available: r.is_available && (!r.sold_out_until || r.sold_out_until < now), outletId: r.outlet_id,
    outletSlug: r.slug, outletName: r.outlet_name, outletOpen: r.is_accepting_orders, orders14d: r.orders_14d, hasOptions: r.has_options,
  }));
}

// ---------------------------------------------------------------------
// Outlet page
// ---------------------------------------------------------------------
export interface MenuItemFull extends Omit<ItemCard, "outletSlug" | "outletName" | "outletOpen" | "orders14d"> {
  categoryId: string | null;
  soldOut: boolean;
  variants: { id: string; name: string; price: number; isDefault: boolean }[];
  addons: { id: string; name: string; price: number; isVeg: boolean; available: boolean }[];
  orders14d: number;
}

export interface OutletDetail extends OutletCard {
  description: string | null;
  campusId: string;
  locationId: string | null;
  minOrderValue: number;
  packagingFee: number;
  acceptsCash: boolean;
  slotInterval: number;
  maxPerSlot: number;
  closureNote: string | null;
  weekHours: { day: number; opens: string; closes: string; isClosed: boolean }[];
  categories: { id: string; name: string }[];
  items: MenuItemFull[];
  offers: { code: string; title: string; description: string | null }[];
}

export async function getOutletDetail(q: Queryable, slug: string, now = new Date()): Promise<OutletDetail | null> {
  const settings = await getSettings(q);
  const r = await q.one<OutletRow & { description: string | null; campus_id: string; location_id: string | null; min_order_value: number; packaging_fee: number; accepts_cash: boolean; slot_interval_minutes: number; max_orders_per_slot: number; closure_note: string | null }>(
    `select o.*, o.avg_prep_minutes, l.name as location_name, h.opens::text, h.closes::text, h.is_closed,
            (select min(i.price) from menu_items i where i.outlet_id = o.id and i.archived_at is null) as min_price,
            (select count(*) from orders x where x.outlet_id = o.id and x.status <> 'cancelled' and x.created_at > now() - interval '7 days') as orders_7d,
            null as offer
       from outlets o left join campus_locations l on l.id = o.location_id
       left join outlet_hours h on h.outlet_id = o.id and h.day_of_week = $2
      where o.slug = $1`,
    [slug, istParts(now).isoDow],
  );
  if (!r || r.status !== "active") return null;
  const [hours, cats, itemRows, variants, addons, offers, pop] = await Promise.all([
    q.query<{ day_of_week: number; opens: string; closes: string; is_closed: boolean }>(`select day_of_week, opens::text, closes::text, is_closed from outlet_hours where outlet_id = $1 order by day_of_week`, [r.id]),
    q.query<{ id: string; name: string }>(`select id, name from menu_categories where outlet_id = $1 and is_active order by sort_order, name`, [r.id]),
    q.query<{ id: string; category_id: string | null; name: string; description: string | null; price: number; image_url: string | null; is_veg: boolean; food_category: FoodCategory; tags: string[]; prep_minutes: number; rating: number | null; is_available: boolean; sold_out_until: Date | null }>(
      `select id, category_id, name, description, price, image_url, is_veg, food_category, tags, prep_minutes, rating, is_available, sold_out_until
         from menu_items i where outlet_id = $1 and archived_at is null
          and (category_id is null or exists (select 1 from menu_categories mc where mc.id = i.category_id and mc.is_active))
        order by sort_order, name`,
      [r.id],
    ),
    q.query<{ id: string; item_id: string; name: string; price: number; is_default: boolean }>(`select v.id, v.item_id, v.name, v.price, v.is_default from menu_item_variants v join menu_items i on i.id = v.item_id where i.outlet_id = $1 order by v.sort_order`, [r.id]),
    q.query<{ id: string; item_id: string; name: string; price: number; is_veg: boolean; is_available: boolean }>(`select a.id, a.item_id, a.name, a.price, a.is_veg, a.is_available from menu_item_addons a join menu_items i on i.id = a.item_id where i.outlet_id = $1 order by a.sort_order`, [r.id]),
    q.query<{ code: string; title: string; description: string | null }>(
      `select code, title, description from promotions where is_active and starts_at <= now() and (ends_at is null or ends_at > now())
         and (outlet_id = $1 or (outlet_id is null and (campus_id is null or campus_id = $2))) order by (outlet_id is null), discount_value desc`,
      [r.id, r.campus_id],
    ),
    q.query<{ menu_item_id: string; n: number }>(
      `select oi.menu_item_id, sum(oi.quantity) as n from order_items oi join orders x on x.id = oi.order_id
        where x.outlet_id = $1 and x.status <> 'cancelled' and x.created_at > now() - interval '14 days' group by 1`,
      [r.id],
    ),
  ]);
  const popMap = new Map(pop.map((p) => [p.menu_item_id, p.n]));
  const card = toOutletCard({ ...r, offer: offers[0]?.title ?? null }, now, settings.demo_relax_hours);
  return {
    ...card,
    description: r.description, campusId: r.campus_id, locationId: r.location_id, minOrderValue: r.min_order_value, packagingFee: r.packaging_fee,
    acceptsCash: r.accepts_cash, slotInterval: r.slot_interval_minutes, maxPerSlot: r.max_orders_per_slot, closureNote: r.closure_note,
    weekHours: hours.map((h) => ({ day: h.day_of_week, opens: h.opens, closes: h.closes, isClosed: h.is_closed })),
    categories: cats,
    offers,
    items: itemRows.map((i) => {
      const soldOut = Boolean(i.sold_out_until && i.sold_out_until > now);
      return {
        id: i.id, categoryId: i.category_id, name: i.name, description: i.description, price: i.price, imageUrl: i.image_url, isVeg: i.is_veg,
        foodCategory: i.food_category, tags: i.tags, prepMinutes: i.prep_minutes, rating: i.rating, available: i.is_available && !soldOut, soldOut,
        outletId: r.id, orders14d: popMap.get(i.id) ?? 0,
        variants: variants.filter((v) => v.item_id === i.id).map((v) => ({ id: v.id, name: v.name, price: v.price, isDefault: v.is_default })),
        addons: addons.filter((a) => a.item_id === i.id).map((a) => ({ id: a.id, name: a.name, price: a.price, isVeg: a.is_veg, available: a.is_available })),
        hasOptions: variants.some((v) => v.item_id === i.id) || addons.some((a) => a.item_id === i.id),
      };
    }),
  };
}

// ---------------------------------------------------------------------
// Home feed
// ---------------------------------------------------------------------
const MEAL_CATEGORIES: Record<Meal, { cats: FoodCategory[]; label: string }> = {
  breakfast: { cats: ["south_indian", "beverages", "sandwiches"], label: "Breakfast between classes" },
  lunch: { cats: ["north_indian", "south_indian", "chinese", "healthy"], label: "Lunch, ready at your slot" },
  snacks: { cats: ["snacks", "beverages", "sandwiches", "desserts"], label: "Evening snacks & chai" },
  dinner: { cats: ["north_indian", "chinese", "pizza", "burgers"], label: "Dinner picks" },
  late_night: { cats: ["snacks", "beverages", "desserts", "burgers"], label: "Late-night cravings" },
};

export async function recommendedItems(q: Queryable, campusId: string, studentId: string | null, now = new Date()) {
  const meal = mealOfDay(now);
  const { cats, label } = MEAL_CATEGORIES[meal];
  let favCats: string[] = [];
  if (studentId) {
    const rows = await q.query<{ food_category: string }>(
      `select oi.food_category from order_items oi join orders o on o.id = oi.order_id
        where o.student_id = $1 and o.status = 'completed' and oi.food_category is not null
        group by 1 order by count(*) desc limit 2`,
      [studentId],
    );
    favCats = rows.map((r) => r.food_category);
  }
  const all = await listItems(q, campusId, { availableOnly: true, sort: "popularity", limit: 80 }, now);
  const score = (i: ItemCard) => (cats.includes(i.foodCategory) ? 3 : 0) + (favCats.includes(i.foodCategory) ? 2 : 0) + Math.min(i.orders14d, 30) / 10 + (i.rating ?? 4) / 5;
  const items = [...all].sort((a, b) => score(b) - score(a));
  // keep variety: max 2 per outlet
  const per = new Map<string, number>();
  const picked = items.filter((i) => {
    const n = per.get(i.outletId) ?? 0;
    if (n >= 2) return false;
    per.set(i.outletId, n + 1);
    return true;
  });
  return { label, reason: favCats.length ? "Based on the time of day and what you usually order" : "Based on the time of day and campus favourites", items: picked.slice(0, 10) };
}

export async function recentlyOrdered(q: Queryable, studentId: string, campusId: string): Promise<ItemCard[]> {
  const ids = await q.query<{ menu_item_id: string }>(
    `select oi.menu_item_id from order_items oi join orders o on o.id = oi.order_id
      where o.student_id = $1 and oi.menu_item_id is not null group by 1 order by max(o.created_at) desc limit 8`,
    [studentId],
  );
  if (!ids.length) return [];
  const items = await listItems(q, campusId, { outletIds: undefined, limit: 200 });
  const map = new Map(items.map((i) => [i.id, i]));
  return ids.map((r) => map.get(r.menu_item_id)).filter((x): x is ItemCard => Boolean(x));
}

export async function activePromotions(q: Queryable, campusId: string) {
  return q.query<{ id: string; code: string; title: string; description: string | null; discount_type: string; discount_value: number; max_discount: number | null; min_order_value: number; ends_at: Date | null; outlet_name: string | null; outlet_slug: string | null }>(
    `select p.id, p.code, p.title, p.description, p.discount_type, p.discount_value, p.max_discount, p.min_order_value, p.ends_at, o.name as outlet_name, o.slug as outlet_slug
       from promotions p left join outlets o on o.id = p.outlet_id
      where p.is_active and p.starts_at <= now() and (p.ends_at is null or p.ends_at > now()) and (p.campus_id is null or p.campus_id = $1)
        and (p.usage_limit_total is null or (select count(*) from promotion_redemptions r where r.promotion_id = p.id and r.status = 'applied') < p.usage_limit_total)
      order by p.discount_value desc`,
    [campusId],
  );
}

export interface ShowcaseDish {
  id: string;
  name: string;
  price: number;
  imageUrl: string;
  outletSlug: string;
  outletName: string;
}

/**
 * Real dishes behind the home hero's photos: for each image path, the best-rated
 * available dish at an active outlet that uses it. Missing ones are skipped, so a
 * merchant archiving a dish just removes its label from the hero.
 */
export async function showcaseDishes(q: Queryable, campusId: string, images: string[]): Promise<ShowcaseDish[]> {
  if (!images.length) return [];
  const rows = await q.query<{ id: string; name: string; price: number; image_url: string; slug: string; outlet_name: string }>(
    `select distinct on (i.image_url) i.id, i.name, i.price, i.image_url, o.slug, o.name as outlet_name
       from menu_items i join outlets o on o.id = i.outlet_id
      where o.campus_id = $1 and o.status = 'active' and i.archived_at is null and i.is_available and i.image_url = any($2::text[])
      order by i.image_url, i.rating desc nulls last, i.name`,
    [campusId, images],
  );
  const byImage = new Map(rows.map((r) => [r.image_url, r]));
  return images.flatMap((img) => {
    const r = byImage.get(img);
    return r ? [{ id: r.id, name: r.name, price: r.price, imageUrl: r.image_url, outletSlug: r.slug, outletName: r.outlet_name }] : [];
  });
}

export async function listCampuses(q: Queryable) {
  return q.query<{ id: string; name: string; short_name: string; city: string; code: string }>(`select id, name, short_name, city, code from campuses where is_active order by name`);
}

export async function defaultCampusId(q: Queryable): Promise<string | null> {
  const r = await q.one<{ id: string }>(`select id from campuses where is_active order by (code = 'DTU') desc, created_at limit 1`);
  return r?.id ?? null;
}
