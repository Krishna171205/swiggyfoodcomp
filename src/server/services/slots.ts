import type { Queryable } from "../db";
import type { Actor } from "../actor";
import { conflict, forbidden, notFound, badRequest } from "../errors";
import { getSettings, audit, signal, outletStaffIds } from "./platform";
import type { After } from "./tx";
import { alternativeSlots, buildSlots, isBookable, type DayHours, type SlotView } from "@/lib/slots";
import { addMinutes, istParts } from "@/lib/time";

export interface SlotBoard {
  slots: SlotView[];
  intervalMin: number;
  maxPerSlot: number;
  prepMinutes: number;
  bufferMin: number;
  workloadDelayMin: number;
  preparingNow: number;
  maxConcurrent: number;
  relaxHours: boolean;
}

/** Live slot availability for an outlet, computed from real bookings. */
export async function outletSlotBoard(q: Queryable, outletId: string, opts: { prepMinutes?: number; now?: Date; includePast?: boolean } = {}): Promise<SlotBoard> {
  const now = opts.now ?? new Date();
  const settings = await getSettings(q);
  const o = await q.one<{ slot_interval_minutes: number; max_orders_per_slot: number; avg_prep_minutes: number; max_concurrent_preparing: number }>(
    `select slot_interval_minutes, max_orders_per_slot, avg_prep_minutes, max_concurrent_preparing from outlets where id = $1`,
    [outletId],
  );
  if (!o) throw notFound("Outlet");
  const hoursRow = await q.one<{ opens: string; closes: string; is_closed: boolean }>(
    `select opens::text, closes::text, is_closed from outlet_hours where outlet_id = $1 and day_of_week = $2`,
    [outletId, istParts(now).isoDow],
  );
  const hours: DayHours | null = hoursRow ? { opens: hoursRow.opens, closes: hoursRow.closes, isClosed: hoursRow.is_closed } : null;
  const preparing = await q.one<{ n: number }>(`select count(*) as n from orders where outlet_id = $1 and status = 'preparing'`, [outletId]);
  const preparingNow = preparing?.n ?? 0;
  const prepMinutes = opts.prepMinutes ?? o.avg_prep_minutes;
  // Kitchen already at its concurrent limit: the next order realistically waits about half a prep cycle.
  const workloadDelayMin = preparingNow >= o.max_concurrent_preparing ? Math.ceil(prepMinutes / 2) : 0;
  const horizon = settings.slot_horizon_min;
  const booked = await q.query<{ slot_start: Date; booked_count: number; capacity: number; is_blocked: boolean }>(
    `select slot_start, booked_count, capacity, is_blocked from pickup_slots where outlet_id = $1 and slot_start >= $2 and slot_start <= $3`,
    [outletId, addMinutes(now, opts.includePast ? -60 : 0), addMinutes(now, horizon + 60)],
  );
  const slots = buildSlots({
    now,
    config: { intervalMin: o.slot_interval_minutes, maxPerSlot: o.max_orders_per_slot, prepMinutes, bufferMin: settings.default_prep_buffer_min, workloadDelayMin, horizonMin: horizon },
    hours,
    relaxHours: settings.demo_relax_hours,
    booked: booked.map((b) => ({ slotStart: b.slot_start, booked: b.booked_count, capacity: b.capacity, blocked: b.is_blocked })),
    maxSlots: 36,
  });
  return { slots, intervalMin: o.slot_interval_minutes, maxPerSlot: o.max_orders_per_slot, prepMinutes, bufferMin: settings.default_prep_buffer_min, workloadDelayMin, preparingNow, maxConcurrent: o.max_concurrent_preparing, relaxHours: settings.demo_relax_hours };
}

/**
 * Reserve one place in a slot. A single upsert does the check-and-increment,
 * so two concurrent checkouts can never both take the last place: the
 * second one gets no row back and is offered alternatives.
 */
export async function reserveSlot(q: Queryable, outletId: string, board: SlotBoard, wanted: Date): Promise<{ slotId: string; slot: SlotView }> {
  const slot = board.slots.find((s) => s.start.getTime() === wanted.getTime());
  if (!slot) throw conflict("That pickup slot is no longer available. Please choose another.", { alternatives: alternativeSlots(board.slots, wanted) });
  if (!isBookable(slot)) throw conflict(slot.status === "blocked" ? "The outlet has paused that slot." : "That slot just filled up.", { alternatives: alternativeSlots(board.slots, wanted) });
  const row = await q.one<{ id: string }>(
    `insert into pickup_slots(outlet_id, slot_start, capacity, booked_count) values ($1, $2, $3, 1)
     on conflict (outlet_id, slot_start) do update set booked_count = pickup_slots.booked_count + 1
       where pickup_slots.booked_count < pickup_slots.capacity and not pickup_slots.is_blocked
     returning id`,
    [outletId, wanted, board.maxPerSlot],
  );
  if (!row) throw conflict("That slot just filled up.", { alternatives: alternativeSlots(board.slots, wanted) });
  return { slotId: row.id, slot };
}

export async function releaseSlot(q: Queryable, slotId: string | null) {
  if (!slotId) return;
  await q.query(`update pickup_slots set booked_count = greatest(booked_count - 1, 0) where id = $1`, [slotId]);
}

// ---------------------------------------------------------------------
// Merchant slot controls
// ---------------------------------------------------------------------
export async function assertOutletStaff(q: Queryable, actor: Actor, outletId: string) {
  if (actor.role === "admin") return;
  const ok = await q.one(`select 1 from outlet_staff where outlet_id = $1 and profile_id = $2`, [outletId, actor.id]);
  if (!ok) throw forbidden("You don't manage this outlet.");
}

export async function setSlotOverride(q: Queryable, after: After, actor: Actor, outletId: string, slotStart: Date, change: { blocked?: boolean; capacity?: number }) {
  await assertOutletStaff(q, actor, outletId);
  const o = await q.one<{ max_orders_per_slot: number; slot_interval_minutes: number }>(`select max_orders_per_slot, slot_interval_minutes from outlets where id = $1`, [outletId]);
  if (!o) throw notFound("Outlet");
  if (slotStart.getTime() % (o.slot_interval_minutes * 60_000) !== 0) throw badRequest("Slot time isn't aligned to the outlet's interval.");
  const existing = await q.one<{ id: string; booked_count: number; capacity: number; is_blocked: boolean }>(
    `select id, booked_count, capacity, is_blocked from pickup_slots where outlet_id = $1 and slot_start = $2 for update`,
    [outletId, slotStart],
  );
  const capacity = change.capacity ?? existing?.capacity ?? o.max_orders_per_slot;
  if (capacity < (existing?.booked_count ?? 0)) throw badRequest(`${existing!.booked_count} orders are already booked in this slot; capacity can't go below that.`);
  if (capacity < 0 || capacity > 200) throw badRequest("Capacity must be between 0 and 200.");
  const blocked = change.blocked ?? existing?.is_blocked ?? false;
  await q.query(
    `insert into pickup_slots(outlet_id, slot_start, capacity, booked_count, is_blocked) values ($1, $2, $3, 0, $4)
     on conflict (outlet_id, slot_start) do update set capacity = excluded.capacity, is_blocked = excluded.is_blocked`,
    [outletId, slotStart, capacity, blocked],
  );
  await audit(q, actor, blocked ? "slot.blocked" : "slot.updated", "pickup_slot", `${outletId}@${slotStart.toISOString()}`, { before: existing ?? null, after: { capacity, blocked } });
  signal(after, "slots.changed", { userIds: await outletStaffIds(q, outletId), roles: ["admin"] });
}
