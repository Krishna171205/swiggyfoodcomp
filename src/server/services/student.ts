import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { badRequest, conflict, notFound } from "../errors";
import { getSettings, notify, signal } from "./platform";
import { coinsBalance } from "./checkout";
import type { After } from "./tx";
import { addMinutes } from "@/lib/time";

// ---------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------
export async function studentProfile(q: Queryable, userId: string) {
  const p = await q.one<{ id: string; email: string; full_name: string; phone: string | null; student_id: string | null; campus_id: string | null; campus: string | null; notification_prefs: Record<string, boolean>; created_at: Date; role: string }>(
    `select p.id, p.email, p.full_name, p.phone, p.student_id, p.campus_id, c.short_name as campus, p.notification_prefs, p.created_at, p.role
       from profiles p left join campuses c on c.id = p.campus_id where p.id = $1`,
    [userId],
  );
  if (!p) throw notFound("Profile");
  const stats = await q.one<{ orders: number; saved: number; fav_outlet: string | null; minutes_saved: number }>(
    `select count(*) filter (where status = 'completed') as orders,
            coalesce(sum(discount + meal_pass_discount + coins_redeemed) filter (where status = 'completed'), 0) as saved,
            (select ol.name from orders x join outlets ol on ol.id = x.outlet_id where x.student_id = $1 and x.status = 'completed' group by ol.name order by count(*) desc limit 1) as fav_outlet,
            -- Rough, explainable estimate: each scheduled pickup avoids ~8 minutes of standing in a counter queue.
            (count(*) filter (where status = 'completed' and fulfilment = 'pickup')) * 8 as minutes_saved
       from orders where student_id = $1`,
    [userId],
  );
  return { ...p, stats: stats!, coins: await coinsBalance(q, userId) };
}

export async function updateProfile(q: Queryable, actor: Actor, input: { fullName: string; phone: string | null; studentId: string | null; campusId: string | null; notificationPrefs?: Record<string, boolean> }) {
  const name = input.fullName.trim();
  if (name.length < 2 || name.length > 80) throw badRequest("Name must be 2–80 characters.");
  if (input.phone && !/^[+\d][\d\s-]{6,18}$/.test(input.phone.trim())) throw badRequest("Enter a valid phone number.");
  if (input.studentId && input.studentId.trim().length > 30) throw badRequest("Student ID is too long.");
  if (input.campusId) {
    const c = await q.one(`select 1 from campuses where id = $1 and is_active`, [input.campusId]);
    if (!c) throw badRequest("Choose an active campus.");
  }
  const prefs = input.notificationPrefs ? Object.fromEntries(Object.entries(input.notificationPrefs).filter(([k]) => ["order_updates", "offers", "campus_polls"].includes(k)).map(([k, v]) => [k, Boolean(v)])) : null;
  await q.query(
    `update profiles set full_name = $2, phone = $3, student_id = $4, campus_id = coalesce($5, campus_id), notification_prefs = coalesce($6::jsonb, notification_prefs) where id = $1`,
    [actor.id, name, input.phone?.trim() || null, input.studentId?.trim() || null, input.campusId, prefs ? JSON.stringify(prefs) : null],
  );
}

// ---------------------------------------------------------------------
// Saved campus addresses (delivery drop points)
// ---------------------------------------------------------------------
export async function listAddresses(q: Queryable, userId: string) {
  return q.query<{ id: string; label: string; note: string | null; is_default: boolean; location_id: string; location: string; kind: string }>(
    `select a.id, a.label, a.note, a.is_default, a.location_id, l.name as location, l.kind
       from user_addresses a join campus_locations l on l.id = a.location_id where a.user_id = $1 order by a.is_default desc, a.created_at`,
    [userId],
  );
}

export async function addAddress(q: Queryable, actor: Actor, input: { locationId: string; label: string; note: string | null; makeDefault: boolean }) {
  const label = input.label.trim();
  if (!label || label.length > 30) throw badRequest("Label must be 1–30 characters.");
  if (input.note && input.note.length > 120) throw badRequest("Keep the note under 120 characters.");
  const loc = await q.one(`select 1 from campus_locations where id = $1 and is_active and is_delivery_point`, [input.locationId]);
  if (!loc) throw badRequest("Pick a campus drop point.");
  const count = await q.one<{ n: number }>(`select count(*) as n from user_addresses where user_id = $1`, [actor.id]);
  if ((count?.n ?? 0) >= 8) throw conflict("You can save up to 8 drop points.");
  const makeDefault = input.makeDefault || (count?.n ?? 0) === 0;
  if (makeDefault) await q.query(`update user_addresses set is_default = false where user_id = $1`, [actor.id]);
  await q.query(`insert into user_addresses(user_id, location_id, label, note, is_default) values ($1,$2,$3,$4,$5)`, [actor.id, input.locationId, label, input.note?.trim() || null, makeDefault]);
}

export async function removeAddress(q: Queryable, actor: Actor, id: string) {
  const r = await q.query<{ is_default: boolean }>(`delete from user_addresses where id = $1 and user_id = $2 returning is_default`, [id, actor.id]);
  if (!r.length) throw notFound("Address");
  if (r[0].is_default) {
    await q.query(`update user_addresses set is_default = true where id = (select id from user_addresses where user_id = $1 order by created_at limit 1)`, [actor.id]);
  }
}

export async function setDefaultAddress(q: Queryable, actor: Actor, id: string) {
  const own = await q.one(`select 1 from user_addresses where id = $1 and user_id = $2`, [id, actor.id]);
  if (!own) throw notFound("Address");
  await q.query(`update user_addresses set is_default = (id = $1) where user_id = $2`, [id, actor.id]);
}

// ---------------------------------------------------------------------
// Favourites
// ---------------------------------------------------------------------
export async function toggleFavouriteOutlet(q: Queryable, actor: Actor, outletId: string) {
  const del = await q.query(`delete from favourite_outlets where user_id = $1 and outlet_id = $2 returning 1`, [actor.id, outletId]);
  if (del.length) return false;
  const ok = await q.one(`select 1 from outlets where id = $1 and status = 'active'`, [outletId]);
  if (!ok) throw notFound("Outlet");
  await q.query(`insert into favourite_outlets(user_id, outlet_id) values ($1, $2) on conflict do nothing`, [actor.id, outletId]);
  return true;
}

export async function toggleFavouriteItem(q: Queryable, actor: Actor, itemId: string) {
  const del = await q.query(`delete from favourite_items where user_id = $1 and menu_item_id = $2 returning 1`, [actor.id, itemId]);
  if (del.length) return false;
  const ok = await q.one(`select 1 from menu_items where id = $1 and archived_at is null`, [itemId]);
  if (!ok) throw notFound("Item");
  await q.query(`insert into favourite_items(user_id, menu_item_id) values ($1, $2) on conflict do nothing`, [actor.id, itemId]);
  return true;
}

export async function favouriteIds(q: Queryable, userId: string) {
  const [o, i] = await Promise.all([
    q.query<{ outlet_id: string }>(`select outlet_id from favourite_outlets where user_id = $1`, [userId]),
    q.query<{ menu_item_id: string }>(`select menu_item_id from favourite_items where user_id = $1`, [userId]),
  ]);
  return { outlets: o.map((r) => r.outlet_id), items: i.map((r) => r.menu_item_id) };
}

// ---------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------
export async function listNotifications(q: Queryable, userId: string, limit = 40) {
  return q.query<{ id: string; kind: string; title: string; body: string | null; link: string | null; read_at: Date | null; created_at: Date }>(
    `select id, kind, title, body, link, read_at, created_at from notifications where user_id = $1 order by created_at desc limit $2`,
    [userId, limit],
  );
}

export async function unreadCount(q: Queryable, userId: string) {
  const r = await q.one<{ n: number }>(`select count(*) as n from notifications where user_id = $1 and read_at is null`, [userId]);
  return r?.n ?? 0;
}

export async function markNotificationsRead(q: Queryable, actor: Actor, id?: string | null) {
  if (id) await q.query(`update notifications set read_at = now() where id = $1 and user_id = $2 and read_at is null`, [id, actor.id]);
  else await q.query(`update notifications set read_at = now() where user_id = $1 and read_at is null`, [actor.id]);
}

// ---------------------------------------------------------------------
// Rewards (Campus Coins) + Meal Pass (concept, simulated payment)
// ---------------------------------------------------------------------
export async function rewardsLedger(q: Queryable, userId: string) {
  const rows = await q.query<{ id: string; kind: string; coins: number; description: string; created_at: Date; order_id: string | null }>(
    `select id, kind, coins, description, created_at, order_id from rewards_transactions where user_id = $1 order by created_at desc limit 60`,
    [userId],
  );
  const totals = await q.one<{ earned: number; redeemed: number }>(
    `select coalesce(sum(coins) filter (where coins > 0), 0) as earned, coalesce(-sum(coins) filter (where coins < 0), 0) as redeemed from rewards_transactions where user_id = $1`,
    [userId],
  );
  return { rows, balance: await coinsBalance(q, userId), earned: totals?.earned ?? 0, redeemed: totals?.redeemed ?? 0 };
}

export async function mealPassStatus(q: Queryable, userId: string) {
  const settings = await getSettings(q);
  const sub = await q.one<{ id: string; started_at: Date; renews_at: Date; price: number }>(
    `select id, started_at, renews_at, price from subscriptions where user_id = $1 and status = 'active' and renews_at > now() limit 1`,
    [userId],
  );
  const saved = sub
    ? await q.one<{ s: number; n: number }>(
        `select coalesce(sum(meal_pass_discount), 0) as s, count(*) as n from orders where student_id = $1 and placed_at >= $2 and status <> 'cancelled' and meal_pass_discount > 0`,
        [userId, sub.started_at],
      )
    : null;
  return {
    active: Boolean(sub),
    subscription: sub,
    // Discount plus the service fee each Meal Pass order skipped.
    savedThisCycle: (saved?.s ?? 0) + (saved?.n ?? 0) * settings.default_service_fee,
    ordersThisCycle: saved?.n ?? 0,
    price: settings.meal_pass_price,
    discountPct: settings.meal_pass_discount_pct,
    maxDiscount: settings.meal_pass_max_discount,
    serviceFee: settings.default_service_fee,
  };
}

export async function subscribeMealPass(q: Queryable, after: After, actor: Actor) {
  if (actor.role !== "student") throw badRequest("Meal Pass is for student accounts.");
  const settings = await getSettings(q);
  await q.query(`update subscriptions set status = 'expired' where user_id = $1 and status = 'active' and renews_at <= now()`, [actor.id]);
  try {
    await q.query(`insert into subscriptions(user_id, plan, status, price, started_at, renews_at) values ($1, 'meal_pass_monthly', 'active', $2, now(), $3)`, [actor.id, settings.meal_pass_price, addMinutes(new Date(), 30 * 24 * 60)]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict("You already have an active Meal Pass.");
    throw e;
  }
  await notify(q, after, [actor.id], { kind: "meal_pass", title: "Meal Pass activated (demo)", body: `${settings.meal_pass_discount_pct}% off every order and no service fee for 30 days. Simulated payment — nothing was charged.`, link: "/rewards" });
}

export async function cancelMealPass(q: Queryable, after: After, actor: Actor) {
  const r = await q.query(`update subscriptions set status = 'cancelled', cancelled_at = now() where user_id = $1 and status = 'active' returning id`, [actor.id]);
  if (!r.length) throw notFound("Active Meal Pass");
  signal(after, "profile.changed", { userIds: [actor.id] });
}

// ---------------------------------------------------------------------
// Campus polls
// ---------------------------------------------------------------------
export async function activePolls(q: Queryable, campusId: string, userId: string | null) {
  const polls = await q.query<{ id: string; question: string; ends_at: Date | null }>(`select id, question, ends_at from campus_polls where campus_id = $1 and is_active and (ends_at is null or ends_at > now()) order by created_at desc`, [campusId]);
  if (!polls.length) return [];
  const ids = polls.map((p) => p.id);
  const [options, mine] = await Promise.all([
    q.query<{ id: string; poll_id: string; label: string; votes: number }>(`select o.id, o.poll_id, o.label, (select count(*) from poll_votes v where v.option_id = o.id) as votes from poll_options o where o.poll_id = any($1::uuid[]) order by o.sort_order`, [ids]),
    userId ? q.query<{ poll_id: string; option_id: string }>(`select poll_id, option_id from poll_votes where user_id = $1 and poll_id = any($2::uuid[])`, [userId, ids]) : Promise.resolve([]),
  ]);
  return polls.map((p) => {
    const opts = options.filter((o) => o.poll_id === p.id);
    return { ...p, total: opts.reduce((s, o) => s + o.votes, 0), myVote: mine.find((m) => m.poll_id === p.id)?.option_id ?? null, options: opts };
  });
}

export async function votePoll(q: Queryable, after: After, actor: Actor, pollId: string, optionId: string) {
  const ok = await q.one(`select 1 from campus_polls p join poll_options o on o.poll_id = p.id where p.id = $1 and o.id = $2 and p.is_active and (p.ends_at is null or p.ends_at > now())`, [pollId, optionId]);
  if (!ok) throw badRequest("This poll is closed.");
  await q.query(`insert into poll_votes(poll_id, option_id, user_id) values ($1,$2,$3) on conflict (poll_id, user_id) do update set option_id = excluded.option_id, created_at = now()`, [pollId, optionId, actor.id]);
  signal(after, "poll.changed", { roles: ["student"] });
}

export async function mySupportTickets(q: Queryable, userId: string) {
  return q.query<{ id: string; subject: string; status: string; created_at: Date; order_number: string | null }>(
    `select t.id, t.subject, t.status, t.created_at, o.order_number from support_tickets t left join orders o on o.id = t.order_id where t.user_id = $1 order by t.created_at desc limit 20`,
    [userId],
  );
}

export async function deliveryPoints(q: Queryable, campusId: string) {
  return q.query<{ id: string; name: string; kind: string }>(
    `select id, name, kind from campus_locations where campus_id = $1 and is_active and is_delivery_point order by name`,
    [campusId],
  );
}

export async function favouritesDetail(q: Queryable, userId: string) {
  const [outlets, items] = await Promise.all([
    q.query<{ id: string; slug: string; name: string; banner_url: string | null; cuisines: string[] }>(
      `select o.id, o.slug, o.name, o.banner_url, o.cuisines from favourite_outlets f join outlets o on o.id = f.outlet_id
        where f.user_id = $1 and o.status = 'active' order by f.created_at desc`,
      [userId],
    ),
    q.query<{ id: string; name: string; price: number; image_url: string | null; slug: string; outlet: string }>(
      `select i.id, i.name, i.price, i.image_url, o.slug, o.name as outlet from favourite_items f join menu_items i on i.id = f.menu_item_id join outlets o on o.id = i.outlet_id
        where f.user_id = $1 and i.archived_at is null and o.status = 'active' order by f.created_at desc`,
      [userId],
    ),
  ]);
  return { outlets, items };
}
