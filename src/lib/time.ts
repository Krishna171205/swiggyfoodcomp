/**
 * Campus time helpers. Every campus in this prototype runs on India Standard
 * Time, which has no daylight saving, so a fixed +05:30 offset is exact. The
 * server may run in UTC (Vercel), so never use Date#getHours for campus logic.
 */
export const CAMPUS_TZ = "Asia/Kolkata";
export const IST_OFFSET_MIN = 330;
const MIN = 60_000;

export interface IstParts {
  year: number;
  month: number; // 0-11
  day: number;
  hour: number;
  minute: number;
  /** ISO day of week: 1 = Monday ... 7 = Sunday */
  isoDow: number;
}

export function istParts(date: Date): IstParts {
  const t = new Date(date.getTime() + IST_OFFSET_MIN * MIN);
  const dow = t.getUTCDay();
  return {
    year: t.getUTCFullYear(),
    month: t.getUTCMonth(),
    day: t.getUTCDate(),
    hour: t.getUTCHours(),
    minute: t.getUTCMinutes(),
    isoDow: dow === 0 ? 7 : dow,
  };
}

/** Build an absolute instant from IST wall-clock components. */
export function istDate(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(Date.UTC(year, month, day, hour, minute) - IST_OFFSET_MIN * MIN);
}

export function istStartOfDay(date: Date): Date {
  const p = istParts(date);
  return istDate(p.year, p.month, p.day);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MIN);
}

/** "HH:MM[:SS]" -> minutes after midnight */
export function timeToMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

/** Minutes after IST midnight for an instant. */
export function istMinuteOfDay(date: Date): number {
  const p = istParts(date);
  return p.hour * 60 + p.minute;
}

/** Round an instant up to the next multiple of `interval` minutes (IST-aligned; IST is a whole 30-min offset). */
export function ceilToInterval(date: Date, interval: number): Date {
  const ms = interval * MIN;
  // IST offset (330 min) is a multiple of 5/10/15/30 so aligning in UTC aligns in IST too.
  return new Date(Math.ceil(date.getTime() / ms) * ms);
}

const fmtTimeIntl = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, hour: "numeric", minute: "2-digit", hour12: true });
const fmtDateIntl = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, day: "numeric", month: "short" });
const fmtDateTimeIntl = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const fmtDayIntl = new Intl.DateTimeFormat("en-IN", { timeZone: CAMPUS_TZ, weekday: "short", day: "numeric", month: "short" });

const toDate = (d: Date | string | number) => (d instanceof Date ? d : new Date(d));

export const fmtTime = (d: Date | string | number) => fmtTimeIntl.format(toDate(d)).replace(/\s?(am|pm)$/i, (m) => m.toUpperCase());
export const fmtDate = (d: Date | string | number) => fmtDateIntl.format(toDate(d));
export const fmtDateTime = (d: Date | string | number) => fmtDateTimeIntl.format(toDate(d)).replace(/\s?(am|pm)$/i, (m) => m.toUpperCase());
export const fmtDay = (d: Date | string | number) => fmtDayIntl.format(toDate(d));

/** "in 12 min", "3 min ago", "just now" */
export function relativeMinutes(target: Date | string | number, now: Date = new Date()): string {
  const diff = Math.round((toDate(target).getTime() - now.getTime()) / MIN);
  if (diff === 0) return "now";
  if (diff > 0) return diff >= 60 ? `in ${Math.floor(diff / 60)}h ${diff % 60}m` : `in ${diff} min`;
  const a = -diff;
  return a >= 60 * 24 ? `${Math.floor(a / 1440)}d ago` : a >= 60 ? `${Math.floor(a / 60)}h ${a % 60}m ago` : `${a} min ago`;
}

export function minutesBetween(a: Date | string | number, b: Date | string | number): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / MIN);
}

/** Time-of-day greeting in campus time. */
export function greeting(now: Date = new Date()): string {
  const h = istParts(now).hour;
  if (h < 5) return "Late night cravings";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export type Meal = "breakfast" | "lunch" | "snacks" | "dinner" | "late_night";
export function mealOfDay(now: Date = new Date()): Meal {
  const h = istParts(now).hour;
  if (h >= 5 && h < 11) return "breakfast";
  if (h >= 11 && h < 15) return "lunch";
  if (h >= 15 && h < 19) return "snacks";
  if (h >= 19 && h < 23) return "dinner";
  return "late_night";
}

/** Instant -> "YYYY-MM-DDTHH:MM" in IST, for <input type="datetime-local">. */
export function toIstInput(d: Date | string | number): string {
  const p = istParts(new Date(d));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month + 1)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** "YYYY-MM-DDTHH:MM" read as IST wall-clock -> instant (null if malformed). */
export function fromIstInput(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
  if (!m) return null;
  const d = istDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d;
}
