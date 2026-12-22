import { addMinutes, ceilToInterval, istMinuteOfDay, istParts, timeToMinutes } from "./time";

/**
 * Smart Slots — rules-based pickup/dispatch scheduling.
 *
 * Inputs are real: the outlet's configured slot interval and per-slot
 * capacity, the prep time of what's in the cart, the platform buffer,
 * today's opening hours, current kitchen workload, and how many orders
 * are already booked into each slot (pickup_slots.booked_count).
 *
 * A slot is the window in which the order will be READY. The database
 * enforces booked_count <= capacity, so even if two students race for the
 * last place, only one booking succeeds.
 */

export interface DayHours {
  opens: string; // "HH:MM"
  closes: string; // "HH:MM" (closes <= opens = overnight)
  isClosed: boolean;
}

export interface SlotConfig {
  intervalMin: number;
  maxPerSlot: number;
  prepMinutes: number;
  bufferMin: number;
  /** Extra wait because the kitchen is already at its concurrent-prep limit. */
  workloadDelayMin: number;
  /** How far ahead to offer slots. */
  horizonMin: number;
}

export interface BookedSlot {
  slotStart: Date;
  booked: number;
  capacity: number;
  blocked: boolean;
}

export type SlotStatus = "available" | "filling" | "full" | "blocked";

export interface SlotView {
  start: Date;
  end: Date;
  capacity: number;
  booked: number;
  available: number;
  status: SlotStatus;
  recommended: boolean;
}

/** True when `minuteOfDay` falls inside an opening window (supports past-midnight hours). */
export function withinHours(minuteOfDay: number, hours: DayHours | null): boolean {
  if (!hours) return true;
  if (hours.isClosed) return false;
  const o = timeToMinutes(hours.opens);
  const c = timeToMinutes(hours.closes);
  if (o === c) return true; // 24h
  return o < c ? minuteOfDay >= o && minuteOfDay < c : minuteOfDay >= o || minuteOfDay < c;
}

export function earliestReadyTime(now: Date, cfg: Pick<SlotConfig, "prepMinutes" | "bufferMin" | "workloadDelayMin">): Date {
  return addMinutes(now, cfg.prepMinutes + cfg.bufferMin + cfg.workloadDelayMin);
}

export function buildSlots(args: {
  now: Date;
  config: SlotConfig;
  hours: DayHours | null;
  relaxHours: boolean;
  booked: BookedSlot[];
  maxSlots?: number;
}): SlotView[] {
  const { now, config, hours, relaxHours } = args;
  const maxSlots = args.maxSlots ?? 24;
  const bookedByStart = new Map(args.booked.map((b) => [b.slotStart.getTime(), b]));
  const first = ceilToInterval(earliestReadyTime(now, config), config.intervalMin);
  const until = addMinutes(now, config.horizonMin);
  const out: SlotView[] = [];
  for (let start = first; start < until && out.length < maxSlots; start = addMinutes(start, config.intervalMin)) {
    if (!relaxHours && !withinHours(istMinuteOfDay(start), hours)) continue;
    const b = bookedByStart.get(start.getTime());
    const capacity = b ? b.capacity : config.maxPerSlot;
    const booked = b ? b.booked : 0;
    const available = Math.max(0, capacity - booked);
    let status: SlotStatus = "available";
    if (b?.blocked) status = "blocked";
    else if (available === 0) status = "full";
    else if (available <= Math.max(1, Math.floor(capacity * 0.25))) status = "filling";
    out.push({ start, end: addMinutes(start, config.intervalMin), capacity, booked, available: status === "blocked" ? 0 : available, status, recommended: false });
  }
  const rec = out.find((s) => s.status === "available" || s.status === "filling");
  if (rec) rec.recommended = true;
  return out;
}

export function isBookable(s: SlotView): boolean {
  return s.status === "available" || s.status === "filling";
}

/** Up to `n` bookable slots closest in time to `wanted` (used when the chosen slot fills up). */
export function alternativeSlots(slots: SlotView[], wanted: Date, n = 3): SlotView[] {
  return slots
    .filter(isBookable)
    .filter((s) => s.start.getTime() !== wanted.getTime())
    .sort((a, b) => Math.abs(a.start.getTime() - wanted.getTime()) - Math.abs(b.start.getTime() - wanted.getTime()))
    .slice(0, n)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

export interface OpenState {
  acceptingNow: boolean;
  label: string;
  tone: "open" | "closed" | "paused";
}

export function outletOpenState(args: {
  now: Date;
  status: string;
  isAcceptingOrders: boolean;
  closedUntil: Date | null;
  hours: DayHours | null;
  relaxHours: boolean;
}): OpenState {
  const { now, hours } = args;
  if (args.status !== "active") return { acceptingNow: false, label: "Unavailable", tone: "closed" };
  if (args.closedUntil && args.closedUntil > now) {
    const p = istParts(args.closedUntil);
    const h = p.hour % 12 || 12;
    return { acceptingNow: false, label: `Temporarily closed · back ${h}:${String(p.minute).padStart(2, "0")} ${p.hour >= 12 ? "PM" : "AM"}`, tone: "paused" };
  }
  if (!args.isAcceptingOrders) return { acceptingNow: false, label: "Not taking orders right now", tone: "paused" };
  // Demo setting: outlets keep taking orders outside their posted hours. Say so
  // rather than showing "open till 11 PM" at 2 AM.
  if (args.relaxHours) {
    const inHours = hours && !hours.isClosed && withinHours(istMinuteOfDay(now), hours);
    return { acceptingNow: true, label: inHours ? `Open till ${fmtHM(hours.closes)}` : "Open · demo hours", tone: "open" };
  }
  if (!hours || hours.isClosed) return { acceptingNow: false, label: "Closed today", tone: "closed" };
  const open = withinHours(istMinuteOfDay(now), hours);
  return open
    ? { acceptingNow: true, label: `Open till ${fmtHM(hours.closes)}`, tone: "open" }
    : { acceptingNow: false, label: `Closed · opens ${fmtHM(hours.opens)}`, tone: "closed" };
}

export function fmtHM(t: string): string {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h >= 12 ? "PM" : "AM"}`;
}
