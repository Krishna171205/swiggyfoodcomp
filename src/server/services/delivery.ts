import { timingSafeEqual } from "node:crypto";
import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { badRequest, conflict, forbidden, notFound, pgCode } from "../errors";
import { adminIds, audit, getSettings, notify, outletStaffIds, signal } from "./platform";
import { applyTransition, lockOrder } from "./orders";
import type { After } from "./tx";
import { checkDeliveryTransition, DELIVERY_TIMESTAMP_COLUMN, mapDistanceMetres, LIVE_DELIVERY_STATUSES } from "@/lib/delivery-state";
import { partnerEarnings } from "@/lib/pricing";
import { newPickupToken, newShortCode } from "@/lib/codes";
import { istStartOfDay } from "@/lib/time";
import type { DeliveryStatus } from "@/lib/constants";

const MAX_OTP_ATTEMPTS = 5;

interface AssignmentRow {
  id: string;
  order_id: string;
  partner_id: string;
  status: DeliveryStatus;
  sim_progress: number;
}

async function lockAssignment(q: Queryable, id: string): Promise<AssignmentRow> {
  const a = await q.one<AssignmentRow>(`select id, order_id, partner_id, status, sim_progress from delivery_assignments where id = $1 for update`, [id]);
  if (!a) throw notFound("Delivery");
  return a;
}

async function setStatus(q: Queryable, a: AssignmentRow, to: DeliveryStatus, actor: Actor | null, note?: string | null, extra: Record<string, unknown> = {}) {
  const col = DELIVERY_TIMESTAMP_COLUMN[to];
  const terminal = ["delivered", "declined", "cancelled", "failed"].includes(to);
  const sets = [`status = $2`, col ? `${col} = now()` : null, terminal ? `ended_at = now()` : null, ...Object.keys(extra).map((k, i) => `${k} = $${i + 3}`)].filter(Boolean).join(", ");
  await q.query(`update delivery_assignments set ${sets} where id = $1`, [a.id, to, ...Object.values(extra)]);
  await q.query(`insert into delivery_status_history(assignment_id, order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,$3,$4,$5,$6,$7)`, [
    a.id, a.order_id, a.status, to, actor?.id ?? null, actor?.role ?? "system", note ?? null,
  ]);
}

async function orderPeople(q: Queryable, orderId: string) {
  const o = await q.one<{ student_id: string; outlet_id: string; order_number: string }>(`select student_id, outlet_id, order_number from orders where id = $1`, [orderId]);
  return { ...o!, staff: await outletStaffIds(q, o!.outlet_id) };
}

function refresh(after: After, people: { student_id: string; staff: string[] }, partnerId?: string) {
  signal(after, "delivery.changed", { userIds: [people.student_id, ...people.staff, partnerId], roles: ["admin", "delivery_partner"] });
}

async function computeJob(q: Queryable, orderId: string) {
  const r = await q.one<{ px: number; py: number; dx: number; dy: number; fee: number }>(
    `select pl.map_x as px, pl.map_y as py, dl.map_x as dx, dl.map_y as dy, o.delivery_fee as fee
       from orders o join outlets ot on ot.id = o.outlet_id join campus_locations pl on pl.id = ot.location_id
       join campus_locations dl on dl.id = o.delivery_location_id where o.id = $1`,
    [orderId],
  );
  const settings = await getSettings(q);
  const distance = r ? mapDistanceMetres({ x: r.px, y: r.py }, { x: r.dx, y: r.dy }) : 0;
  return { distance, earnings: partnerEarnings(settings.partner_base_pay, r?.fee ?? 0, distance) };
}

async function assertPartner(q: Queryable, actor: Actor) {
  if (actor.role !== "delivery_partner") throw forbidden("Only delivery partners can do this.");
  const p = await q.one<{ is_online: boolean; status: string; campus_id: string }>(`select is_online, status, campus_id from delivery_partners where id = $1`, [actor.id]);
  if (!p) throw forbidden("Your delivery partner profile isn't set up.");
  if (p.status !== "active") throw forbidden("Your partner account is suspended.");
  return p;
}

async function eligibleOrder(q: Queryable, orderId: string, campusId: string) {
  const o = await lockOrder(q, orderId);
  if (o.fulfilment !== "delivery") throw badRequest("This is a pickup order.");
  if (!["accepted", "preparing", "ready"].includes(o.status)) throw conflict("This order isn't waiting for a delivery partner any more.");
  if (o.campus_id !== campusId) throw badRequest("This order is on a different campus.");
  const live = await q.one(`select 1 from delivery_assignments where order_id = $1 and status = any($2::text[])`, [orderId, LIVE_DELIVERY_STATUSES]);
  if (live) throw conflict("Another partner already has this job.");
  return o;
}

// ---------------------------------------------------------------------
// Partner availability
// ---------------------------------------------------------------------
export async function setOnline(q: Queryable, after: After, actor: Actor, online: boolean) {
  await assertPartner(q, actor);
  if (!online) {
    const busy = await q.one(`select 1 from delivery_assignments where partner_id = $1 and status in ('accepted','at_merchant','picked_up','en_route','at_customer')`, [actor.id]);
    if (busy) throw conflict("Finish your current delivery before going offline.");
    // Offers waiting on an offline partner go back to the pool.
    const offers = await q.query<AssignmentRow>(`select id, order_id, partner_id, status, sim_progress from delivery_assignments where partner_id = $1 and status = 'assigned' for update`, [actor.id]);
    for (const a of offers) await setStatus(q, a, "declined", actor, "Partner went offline", { decline_reason: "Went offline" });
  }
  await q.query(`update delivery_partners set is_online = $2, last_online_at = case when $2 then now() else last_online_at end where id = $1`, [actor.id, online]);
  signal(after, "partners.changed", { roles: ["admin"] });
}

// ---------------------------------------------------------------------
// Taking jobs
// ---------------------------------------------------------------------
export async function acceptFromPool(q: Queryable, after: After, actor: Actor, orderId: string) {
  const p = await assertPartner(q, actor);
  if (!p.is_online) throw conflict("Go online to accept delivery requests.");
  await eligibleOrder(q, orderId, p.campus_id);
  const job = await computeJob(q, orderId);
  const id = crypto.randomUUID();
  await q.query(`savepoint take_job`);
  try {
    await q.query(
      `insert into delivery_assignments(id, order_id, partner_id, status, source, assigned_by, earnings, distance_m, accepted_at) values ($1,$2,$3,'accepted','self_accept',$3,$4,$5, now())`,
      [id, orderId, actor.id, job.earnings, job.distance],
    );
    await q.query(`release savepoint take_job`);
  } catch (e) {
    await q.query(`rollback to savepoint take_job`);
    if (pgCode(e) === "23505") throw conflict("You can carry one delivery at a time, or this job was just taken.");
    throw e;
  }
  await q.query(`insert into delivery_status_history(assignment_id, order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,null,'accepted',$3,'delivery_partner','Accepted from open requests')`, [id, orderId, actor.id]);
  const people = await orderPeople(q, orderId);
  await notify(q, after, [people.student_id], { kind: "delivery_assigned", title: "Delivery partner assigned", body: `${actor.fullName} will deliver ${people.order_number}.`, link: `/orders/${orderId}`, orderId });
  await notify(q, after, people.staff, { kind: "delivery_assigned", title: `${actor.fullName} is collecting ${people.order_number}`, body: "Hand over after verifying their pickup code.", link: `/merchant/orders/${orderId}`, orderId });
  refresh(after, people, actor.id);
  return id;
}

export async function respondToOffer(q: Queryable, after: After, actor: Actor, assignmentId: string, accept: boolean, reason?: string | null) {
  await assertPartner(q, actor);
  const a = await lockAssignment(q, assignmentId);
  if (a.partner_id !== actor.id) throw notFound("Delivery");
  const to: DeliveryStatus = accept ? "accepted" : "declined";
  const check = checkDeliveryTransition({ from: a.status, to, actor: "delivery_partner", reason });
  if (!check.ok) throw conflict(check.reason);
  const people = await orderPeople(q, a.order_id);
  if (accept) {
    await q.query(`savepoint accept_offer`);
    try {
      await setStatus(q, a, "accepted", actor);
      await q.query(`release savepoint accept_offer`);
    } catch (e) {
      await q.query(`rollback to savepoint accept_offer`);
      if (pgCode(e) === "23505") throw conflict("Finish your current delivery before accepting another.");
      throw e;
    }
    await notify(q, after, [people.student_id], { kind: "delivery_assigned", title: "Delivery partner assigned", body: `${actor.fullName} will deliver ${people.order_number}.`, link: `/orders/${a.order_id}`, orderId: a.order_id });
    await notify(q, after, people.staff, { kind: "delivery_assigned", title: `${actor.fullName} accepted ${people.order_number}`, link: `/merchant/orders/${a.order_id}`, orderId: a.order_id });
  } else {
    await setStatus(q, a, "declined", actor, reason, { decline_reason: reason });
    await notify(q, after, await adminIds(q), { kind: "delivery_declined", title: `${actor.fullName} declined ${people.order_number}`, body: reason ?? undefined, link: "/admin/deliveries", orderId: a.order_id });
  }
  refresh(after, people, actor.id);
}

// ---------------------------------------------------------------------
// On the job
// ---------------------------------------------------------------------
export async function partnerAdvance(q: Queryable, after: After, actor: Actor, assignmentId: string, to: "at_merchant" | "en_route" | "at_customer") {
  await assertPartner(q, actor);
  const a = await lockAssignment(q, assignmentId);
  if (a.partner_id !== actor.id) throw notFound("Delivery");
  const check = checkDeliveryTransition({ from: a.status, to, actor: "delivery_partner" });
  if (!check.ok) throw conflict(check.reason);
  await setStatus(q, a, to, actor, null, to === "at_customer" ? { sim_progress: 100 } : to === "en_route" ? { sim_progress: 10 } : {});
  const people = await orderPeople(q, a.order_id);
  if (to === "at_merchant") {
    await notify(q, after, people.staff, { kind: "partner_arrived", title: `${actor.fullName} has arrived`, body: `Collecting ${people.order_number}. Verify their pickup code to hand over.`, link: `/merchant/orders/${a.order_id}`, orderId: a.order_id });
  }
  if (to === "en_route") await notify(q, after, [people.student_id], { kind: "delivery_en_route", title: "Your order is on the way", body: `${actor.fullName} is heading to you.`, link: `/orders/${a.order_id}`, orderId: a.order_id });
  if (to === "at_customer") await notify(q, after, [people.student_id], { kind: "delivery_arrived", title: "Your delivery partner is here", body: "Share your 4-digit delivery OTP to receive the order.", link: `/orders/${a.order_id}`, orderId: a.order_id });
  refresh(after, people, actor.id);
}

/** Demo-only: nudge the simulated route forward. No GPS is connected. */
export async function simulateProgress(q: Queryable, after: After, actor: Actor, assignmentId: string) {
  await assertPartner(q, actor);
  const a = await lockAssignment(q, assignmentId);
  if (a.partner_id !== actor.id) throw notFound("Delivery");
  if (a.status !== "en_route") throw conflict("Start the delivery first.");
  await q.query(`update delivery_assignments set sim_progress = least(sim_progress + 30, 95) where id = $1`, [a.id]);
  refresh(after, await orderPeople(q, a.order_id), actor.id);
}

export async function verifyDeliveryOtp(q: Queryable, after: After, actor: Actor, assignmentId: string, otp: string) {
  await assertPartner(q, actor);
  const a = await lockAssignment(q, assignmentId);
  if (a.partner_id !== actor.id) throw notFound("Delivery");
  if (a.status === "delivered") throw conflict("Already delivered.");
  const check = checkDeliveryTransition({ from: a.status, to: "delivered", actor: "delivery_partner", otpVerified: true });
  if (!check.ok) throw conflict(a.status === "en_route" ? "Mark that you've reached the customer first." : check.reason);
  const t = await q.one<{ code: string; attempts: number; verified_at: Date | null }>(`select code, attempts, verified_at from delivery_tokens where order_id = $1 for update`, [a.order_id]);
  if (!t) throw notFound("Delivery OTP");
  if (t.verified_at) throw conflict("This delivery was already verified.");
  if (t.attempts >= MAX_OTP_ATTEMPTS) throw conflict("Too many wrong attempts. Ask campus support to help complete this delivery.");
  const given = Buffer.from(otp.trim().padStart(4, "0").slice(0, 4));
  const ok = /^\d{4}$/.test(otp.trim()) && timingSafeEqual(given, Buffer.from(t.code));
  if (!ok) {
    // Count the attempt. We return (not throw) so the transaction commits and the attempt can't be retried away.
    await q.query(`update delivery_tokens set attempts = attempts + 1 where order_id = $1`, [a.order_id]);
    const left = MAX_OTP_ATTEMPTS - t.attempts - 1;
    return { ok: false as const, message: left > 0 ? `Incorrect OTP. ${left} attempt${left === 1 ? "" : "s"} left.` : "Incorrect OTP. No attempts left — contact support." };
  }
  await q.query(`update delivery_tokens set verified_at = now() where order_id = $1`, [a.order_id]);
  await setStatus(q, a, "delivered", actor, "OTP verified", { sim_progress: 100 });
  const order = await lockOrder(q, a.order_id);
  await applyTransition(q, after, actor, order, "completed", { verified: "delivery_otp", note: "Delivery OTP verified" });
  refresh(after, await orderPeople(q, a.order_id), actor.id);
  return { ok: true as const, message: `Delivered ${order.order_number}` };
}

export async function reportFailure(q: Queryable, after: After, actor: Actor, assignmentId: string, reason: string) {
  const a = await lockAssignment(q, assignmentId);
  if (actor.role === "delivery_partner") {
    await assertPartner(q, actor);
    if (a.partner_id !== actor.id) throw notFound("Delivery");
  } else if (actor.role !== "admin") throw forbidden();
  const check = checkDeliveryTransition({ from: a.status, to: "failed", actor: actor.role === "admin" ? "admin" : "delivery_partner", reason });
  if (!check.ok) throw conflict(check.reason);
  await setStatus(q, a, "failed", actor, reason, { failure_reason: reason });
  const order = await lockOrder(q, a.order_id);
  if (order.status === "out_for_delivery") {
    await applyTransition(q, after, actor, order, "ready", { note: `Delivery failed: ${reason}. Returned for re-dispatch.` });
    // Fresh single-use handoff code for the next partner.
    await q.query(`update pickup_tokens set token = $2, short_code = $3, status = 'active', used_at = null, used_by = null where order_id = $1`, [a.order_id, newPickupToken(), newShortCode()]);
  }
  const people = await orderPeople(q, a.order_id);
  await notify(q, after, [people.student_id], { kind: "delivery_failed", title: "Delivery attempt failed", body: `${reason}. Campus support will re-dispatch or contact you.`, link: `/orders/${a.order_id}`, orderId: a.order_id });
  await notify(q, after, [...(await adminIds(q)), ...people.staff], { kind: "delivery_failed", title: `Delivery failed: ${people.order_number}`, body: reason, link: "/admin/deliveries", orderId: a.order_id });
  if (actor.role === "admin") await audit(q, actor, "delivery.failed", "delivery_assignment", a.id, { metadata: { reason } });
  refresh(after, people, a.partner_id);
}

export async function reportIssue(q: Queryable, after: After, actor: Actor, assignmentId: string, issue: string) {
  await assertPartner(q, actor);
  const a = await lockAssignment(q, assignmentId);
  if (a.partner_id !== actor.id) throw notFound("Delivery");
  if (!issue.trim()) throw badRequest("Describe the issue.");
  await q.query(`insert into delivery_status_history(assignment_id, order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,$3,$3,$4,'delivery_partner',$5)`, [a.id, a.order_id, a.status, actor.id, `Issue reported: ${issue.trim().slice(0, 200)}`]);
  const people = await orderPeople(q, a.order_id);
  await notify(q, after, [...(await adminIds(q)), ...people.staff], { kind: "delivery_issue", title: `Partner reported an issue on ${people.order_number}`, body: issue.trim().slice(0, 140), link: "/admin/deliveries", orderId: a.order_id });
  refresh(after, people, actor.id);
}

// ---------------------------------------------------------------------
// Partner reads
// ---------------------------------------------------------------------
export interface JobCard {
  assignmentId: string | null;
  orderId: string;
  orderNumber: string;
  status: DeliveryStatus | "open";
  orderStatus: string;
  outletName: string;
  pickupName: string;
  pickupX: number;
  pickupY: number;
  dropName: string;
  dropX: number;
  dropY: number;
  dropNote: string | null;
  customerFirstName: string;
  distanceM: number;
  earnings: number;
  readyBy: Date;
  deliverBy: Date | null;
  items: string;
  itemCount: number;
  simProgress: number;
  assignedAt: Date | null;
}

const JOB_SELECT = `
  o.id as order_id, o.order_number, o.status as order_status, ot.name as outlet_name, pl.name as pickup_name, pl.map_x as px, pl.map_y as py,
  dl.name as drop_name, dl.map_x as dx, dl.map_y as dy, o.delivery_note, split_part(p.full_name, ' ', 1) as first_name, o.scheduled_for, o.estimated_delivery_at, o.delivery_fee,
  (select string_agg(oi.quantity || '× ' || oi.item_name, ', ') from order_items oi where oi.order_id = o.id) as items,
  (select sum(oi.quantity) from order_items oi where oi.order_id = o.id) as item_count`;

type JobRow = { order_id: string; order_number: string; order_status: string; outlet_name: string; pickup_name: string; px: number; py: number; drop_name: string; dx: number; dy: number; delivery_note: string | null; first_name: string; scheduled_for: Date; estimated_delivery_at: Date | null; delivery_fee: number; items: string; item_count: number; id?: string; status?: DeliveryStatus; earnings?: number; distance_m?: number; sim_progress?: number; assigned_at?: Date };

function toJob(r: JobRow, basePay: number): JobCard {
  const distanceM = r.distance_m ?? mapDistanceMetres({ x: r.px, y: r.py }, { x: r.dx, y: r.dy });
  return {
    assignmentId: r.id ?? null, orderId: r.order_id, orderNumber: r.order_number, status: r.status ?? "open", orderStatus: r.order_status, outletName: r.outlet_name,
    pickupName: r.pickup_name, pickupX: r.px, pickupY: r.py, dropName: r.drop_name, dropX: r.dx, dropY: r.dy, dropNote: r.delivery_note, customerFirstName: r.first_name,
    distanceM, earnings: r.earnings ?? partnerEarnings(basePay, r.delivery_fee, distanceM), readyBy: r.scheduled_for, deliverBy: r.estimated_delivery_at,
    items: r.items, itemCount: r.item_count, simProgress: r.sim_progress ?? 0, assignedAt: r.assigned_at ?? null,
  };
}

export async function openRequests(q: Queryable, campusId: string): Promise<JobCard[]> {
  const settings = await getSettings(q);
  const rows = await q.query<JobRow>(
    `select ${JOB_SELECT}
       from orders o join outlets ot on ot.id = o.outlet_id join campus_locations pl on pl.id = ot.location_id
       join campus_locations dl on dl.id = o.delivery_location_id join profiles p on p.id = o.student_id
      where o.fulfilment = 'delivery' and o.status in ('accepted','preparing','ready') and o.campus_id = $1
        and not exists (select 1 from delivery_assignments a where a.order_id = o.id and a.status = any($2::text[]))
      order by o.scheduled_for`,
    [campusId, LIVE_DELIVERY_STATUSES],
  );
  return rows.map((r) => toJob(r, settings.partner_base_pay));
}

export async function partnerJobs(q: Queryable, partnerId: string, statuses: string[]): Promise<JobCard[]> {
  const settings = await getSettings(q);
  const rows = await q.query<JobRow>(
    `select ${JOB_SELECT}, a.id, a.status, a.earnings, a.distance_m, a.sim_progress, a.assigned_at
       from delivery_assignments a join orders o on o.id = a.order_id join outlets ot on ot.id = o.outlet_id
       join campus_locations pl on pl.id = ot.location_id join campus_locations dl on dl.id = o.delivery_location_id join profiles p on p.id = o.student_id
      where a.partner_id = $1 and a.status = any($2::text[]) order by a.created_at desc`,
    [partnerId, statuses],
  );
  return rows.map((r) => toJob(r, settings.partner_base_pay));
}

export async function partnerHome(q: Queryable, actor: Actor) {
  const p = await q.one<{ is_online: boolean; vehicle_type: string; rating: number; status: string; campus_id: string; last_online_at: Date | null }>(`select is_online, vehicle_type, rating, status, campus_id, last_online_at from delivery_partners where id = $1`, [actor.id]);
  if (!p) throw forbidden("Your delivery partner profile isn't set up.");
  const today = istStartOfDay(new Date());
  const [current, offers, pool, stats] = await Promise.all([
    partnerJobs(q, actor.id, ["accepted", "at_merchant", "picked_up", "en_route", "at_customer"]),
    partnerJobs(q, actor.id, ["assigned"]),
    p.is_online ? openRequests(q, p.campus_id) : Promise.resolve([]),
    q.one<{ today_n: number; today_earn: number; total_earn: number; total_n: number; avg_min: number | null }>(
      `select count(*) filter (where delivered_at >= $2) as today_n,
              coalesce(sum(earnings) filter (where delivered_at >= $2), 0) as today_earn,
              coalesce(sum(earnings) filter (where status = 'delivered'), 0) as total_earn,
              count(*) filter (where status = 'delivered') as total_n,
              avg(extract(epoch from (delivered_at - picked_up_at)) / 60) filter (where status = 'delivered' and picked_up_at is not null) as avg_min
         from delivery_assignments where partner_id = $1`,
      [actor.id, today],
    ),
  ]);
  return { partner: p, current: current[0] ?? null, offers, pool, stats: { todayCount: stats?.today_n ?? 0, todayEarnings: stats?.today_earn ?? 0, totalEarnings: stats?.total_earn ?? 0, totalCount: stats?.total_n ?? 0, avgMinutes: stats?.avg_min ? Math.round(stats.avg_min) : null } };
}

export async function partnerHistory(q: Queryable, partnerId: string) {
  return q.query<{ id: string; order_number: string; status: string; outlet_name: string; drop_name: string; earnings: number; distance_m: number; assigned_at: Date; picked_up_at: Date | null; delivered_at: Date | null; ended_at: Date | null; minutes: number | null; reason: string | null }>(
    `select a.id, o.order_number, a.status, ot.name as outlet_name, dl.name as drop_name, a.earnings, a.distance_m, a.assigned_at, a.picked_up_at, a.delivered_at, a.ended_at,
            round(extract(epoch from (a.delivered_at - a.picked_up_at)) / 60) as minutes, coalesce(a.failure_reason, a.cancel_reason, a.decline_reason) as reason
       from delivery_assignments a join orders o on o.id = a.order_id join outlets ot on ot.id = o.outlet_id join campus_locations dl on dl.id = o.delivery_location_id
      where a.partner_id = $1 and a.status in ('delivered','cancelled','failed','declined') order by coalesce(a.ended_at, a.created_at) desc limit 100`,
    [partnerId],
  );
}

/** One job as its partner sees it: enough to deliver, nothing more (no OTP, no phone number). */
export async function partnerAssignment(q: Queryable, actor: Actor, assignmentId: string) {
  const settings = await getSettings(q);
  const r = await q.one<JobRow & { partner_id: string; accepted_at: Date | null; at_merchant_at: Date | null; picked_up_at: Date | null; en_route_at: Date | null; at_customer_at: Date | null; delivered_at: Date | null; failure_reason: string | null; cancel_reason: string | null; otp_attempts: number | null }>(
    `select ${JOB_SELECT}, a.id, a.status, a.earnings, a.distance_m, a.sim_progress, a.assigned_at, a.partner_id, a.accepted_at, a.at_merchant_at, a.picked_up_at, a.en_route_at,
            a.at_customer_at, a.delivered_at, a.failure_reason, a.cancel_reason, (select attempts from delivery_tokens t where t.order_id = o.id) as otp_attempts
       from delivery_assignments a join orders o on o.id = a.order_id join outlets ot on ot.id = o.outlet_id
       join campus_locations pl on pl.id = ot.location_id join campus_locations dl on dl.id = o.delivery_location_id join profiles p on p.id = o.student_id
      where a.id = $1`,
    [assignmentId],
  );
  if (!r || (r.partner_id !== actor.id && actor.role !== "admin")) return null;
  const history = await q.query<{ from_status: string | null; to_status: string; created_at: Date; note: string | null; actor_role: string | null }>(`select from_status, to_status, created_at, note, actor_role from delivery_status_history where assignment_id = $1 order by created_at`, [assignmentId]);
  // The counter handoff code is shown only while the partner is collecting.
  const code = ["accepted", "at_merchant"].includes(r.status!) ? await q.one<{ short_code: string; token: string }>(`select short_code, token from pickup_tokens where order_id = $1 and status = 'active'`, [r.order_id]) : null;
  return {
    job: toJob(r, settings.partner_base_pay),
    times: { accepted: r.accepted_at, atMerchant: r.at_merchant_at, pickedUp: r.picked_up_at, enRoute: r.en_route_at, atCustomer: r.at_customer_at, delivered: r.delivered_at },
    failureReason: r.failure_reason, cancelReason: r.cancel_reason, otpAttemptsLeft: MAX_OTP_ATTEMPTS - (r.otp_attempts ?? 0),
    handoffCode: code?.short_code ?? null, handoffToken: code?.token ?? null,
    history: history.map((h) => ({ from: h.from_status, to: h.to_status, at: h.created_at, note: h.note, role: h.actor_role })),
  };
}

// ---------------------------------------------------------------------
// Admin dispatch
// ---------------------------------------------------------------------
export async function adminAssign(q: Queryable, after: After, actor: Actor, orderId: string, partnerId: string, note?: string) {
  if (actor.role !== "admin") throw forbidden();
  const p = await q.one<{ is_online: boolean; status: string; campus_id: string; full_name: string }>(`select dp.is_online, dp.status, dp.campus_id, pr.full_name from delivery_partners dp join profiles pr on pr.id = dp.id where dp.id = $1`, [partnerId]);
  if (!p) throw notFound("Delivery partner");
  if (p.status !== "active") throw conflict(`${p.full_name} is suspended.`);
  if (!p.is_online) throw conflict(`${p.full_name} is offline. Only online partners can be assigned.`);
  await eligibleOrder(q, orderId, p.campus_id);
  const job = await computeJob(q, orderId);
  const id = crypto.randomUUID();
  await q.query(`insert into delivery_assignments(id, order_id, partner_id, status, source, assigned_by, earnings, distance_m) values ($1,$2,$3,'assigned','admin',$4,$5,$6)`, [id, orderId, partnerId, actor.id, job.earnings, job.distance]);
  await q.query(`insert into delivery_status_history(assignment_id, order_id, from_status, to_status, actor_id, actor_role, note) values ($1,$2,null,'assigned',$3,'admin',$4)`, [id, orderId, actor.id, note ?? "Assigned by campus ops"]);
  const people = await orderPeople(q, orderId);
  await notify(q, after, [partnerId], { kind: "delivery_offer", title: `New delivery: ${people.order_number}`, body: `Campus ops assigned you a job · ₹${job.earnings} earning. Accept or decline.`, link: `/delivery/assignments/${id}`, orderId });
  await audit(q, actor, "delivery.assigned", "delivery_assignment", id, { after: { orderId, partnerId } });
  refresh(after, people, partnerId);
  return id;
}

export async function adminCancelAssignment(q: Queryable, after: After, actor: Actor, assignmentId: string, reason: string) {
  if (actor.role !== "admin") throw forbidden();
  const a = await lockAssignment(q, assignmentId);
  const check = checkDeliveryTransition({ from: a.status, to: "cancelled", actor: "admin", reason });
  if (!check.ok) throw conflict(a.status === "picked_up" || a.status === "en_route" || a.status === "at_customer" ? "The partner already has the food. Mark the delivery failed instead." : check.reason);
  await setStatus(q, a, "cancelled", actor, reason, { cancel_reason: reason });
  const people = await orderPeople(q, a.order_id);
  await notify(q, after, [a.partner_id], { kind: "delivery_cancelled", title: `Assignment ${people.order_number} cancelled`, body: reason, link: "/delivery", orderId: a.order_id });
  await audit(q, actor, "delivery.assignment_cancelled", "delivery_assignment", a.id, { before: { status: a.status }, metadata: { reason } });
  refresh(after, people, a.partner_id);
}

export async function adminReassign(q: Queryable, after: After, actor: Actor, assignmentId: string, newPartnerId: string, reason: string) {
  const a = await lockAssignment(q, assignmentId);
  if (a.partner_id === newPartnerId) throw badRequest("Choose a different partner.");
  await adminCancelAssignment(q, after, actor, assignmentId, `Reassigned: ${reason}`);
  const id = await adminAssign(q, after, actor, a.order_id, newPartnerId, `Reassigned from previous partner: ${reason}`);
  await audit(q, actor, "delivery.reassigned", "delivery_assignment", id, { before: { partnerId: a.partner_id }, after: { partnerId: newPartnerId }, metadata: { reason } });
  return id;
}

export async function adminSetPartnerOnline(q: Queryable, after: After, actor: Actor, partnerId: string, online: boolean) {
  if (actor.role !== "admin") throw forbidden();
  if (!online) {
    const busy = await q.one(`select 1 from delivery_assignments where partner_id = $1 and status in ('accepted','at_merchant','picked_up','en_route','at_customer')`, [partnerId]);
    if (busy) throw conflict("This partner is mid-delivery.");
  }
  await q.query(`update delivery_partners set is_online = $2, last_online_at = case when $2 then now() else last_online_at end where id = $1`, [partnerId, online]);
  await audit(q, actor, online ? "partner.set_online" : "partner.set_offline", "delivery_partner", partnerId);
  signal(after, "partners.changed", { userIds: [partnerId], roles: ["admin"] });
}

export async function dispatchBoard(q: Queryable, campusId: string | null) {
  const settings = await getSettings(q);
  const [unassigned, live, ended, partners] = await Promise.all([
    q.query<JobRow>(
      `select ${JOB_SELECT}
         from orders o join outlets ot on ot.id = o.outlet_id join campus_locations pl on pl.id = ot.location_id
         join campus_locations dl on dl.id = o.delivery_location_id join profiles p on p.id = o.student_id
        where o.fulfilment = 'delivery' and o.status in ('placed','accepted','preparing','ready') and ($1::uuid is null or o.campus_id = $1)
          and not exists (select 1 from delivery_assignments a where a.order_id = o.id and a.status = any($2::text[]))
        order by o.scheduled_for`,
      [campusId, LIVE_DELIVERY_STATUSES],
    ),
    q.query<JobRow & { partner_name: string; partner_id: string }>(
      `select ${JOB_SELECT}, a.id, a.status, a.earnings, a.distance_m, a.sim_progress, a.assigned_at, pr.full_name as partner_name, a.partner_id
         from delivery_assignments a join orders o on o.id = a.order_id join outlets ot on ot.id = o.outlet_id
         join campus_locations pl on pl.id = ot.location_id join campus_locations dl on dl.id = o.delivery_location_id join profiles p on p.id = o.student_id
         join profiles pr on pr.id = a.partner_id
        where a.status = any($1::text[]) and ($2::uuid is null or o.campus_id = $2) order by a.created_at`,
      [LIVE_DELIVERY_STATUSES, campusId],
    ),
    q.query<JobRow & { partner_name: string; partner_id: string; ended_at: Date; reason: string | null }>(
      `select ${JOB_SELECT}, a.id, a.status, a.earnings, a.distance_m, a.sim_progress, a.assigned_at, pr.full_name as partner_name, a.partner_id, a.ended_at,
              coalesce(a.failure_reason, a.cancel_reason, a.decline_reason) as reason
         from delivery_assignments a join orders o on o.id = a.order_id join outlets ot on ot.id = o.outlet_id
         join campus_locations pl on pl.id = ot.location_id join campus_locations dl on dl.id = o.delivery_location_id join profiles p on p.id = o.student_id
         join profiles pr on pr.id = a.partner_id
        where a.status in ('delivered','failed') and a.ended_at > now() - interval '24 hours' and ($1::uuid is null or o.campus_id = $1)
        order by a.ended_at desc limit 40`,
      [campusId],
    ),
    q.query<{ id: string; full_name: string; is_online: boolean; status: string; vehicle_type: string; rating: number; active_job: string | null; active_status: string | null; today_n: number }>(
      `select dp.id, pr.full_name, dp.is_online, dp.status, dp.vehicle_type, dp.rating,
              (select o.order_number from delivery_assignments a join orders o on o.id = a.order_id where a.partner_id = dp.id and a.status in ('assigned','accepted','at_merchant','picked_up','en_route','at_customer') order by a.created_at desc limit 1) as active_job,
              (select a.status from delivery_assignments a where a.partner_id = dp.id and a.status in ('assigned','accepted','at_merchant','picked_up','en_route','at_customer') order by a.created_at desc limit 1) as active_status,
              (select count(*) from delivery_assignments a where a.partner_id = dp.id and a.status = 'delivered' and a.delivered_at > now() - interval '24 hours') as today_n
         from delivery_partners dp join profiles pr on pr.id = dp.id where ($1::uuid is null or dp.campus_id = $1) order by dp.is_online desc, pr.full_name`,
      [campusId],
    ),
  ]);
  const now = Date.now();
  const mapLive = (r: JobRow & { partner_name: string; partner_id: string }) => ({ ...toJob(r, settings.partner_base_pay), partnerName: r.partner_name, partnerId: r.partner_id, delayed: Boolean(r.estimated_delivery_at && r.estimated_delivery_at.getTime() < now) });
  return {
    unassigned: unassigned.map((r) => ({ ...toJob(r, settings.partner_base_pay), delayed: r.scheduled_for.getTime() < now })),
    live: live.map(mapLive),
    ended: ended.map((r) => ({ ...mapLive(r), endedAt: r.ended_at, reason: r.reason })),
    partners,
  };
}
