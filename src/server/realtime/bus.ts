import { EventEmitter } from "node:events";
import type { Role } from "@/lib/constants";

/**
 * In-process live-event bus used by the local demo server and as a
 * low-latency path everywhere: server code publishes after a transaction
 * commits; /api/events streams matching events to connected browsers
 * (Server-Sent Events), which then refresh their view.
 *
 * With Supabase configured, browsers additionally subscribe to Supabase
 * Realtime (notifications/orders tables, RLS-filtered), which works across
 * serverless instances. Every client also polls as a last-resort fallback.
 */
export interface LiveEvent {
  id: string;
  type: string;
  /** Users who should receive it. */
  userIds: string[];
  /** Every signed-in user with one of these roles also receives it. */
  roles: Role[];
  title?: string;
  body?: string;
  link?: string;
  /** Show as a toast (true for notifications) or refresh silently. */
  toast?: boolean;
  at: number;
}

const g = globalThis as unknown as { __grabbitBus?: EventEmitter };
const bus = (g.__grabbitBus ??= (() => {
  const e = new EventEmitter();
  e.setMaxListeners(500);
  return e;
})());

export function publish(e: Omit<LiveEvent, "id" | "at">): void {
  bus.emit("event", { ...e, id: crypto.randomUUID(), at: Date.now() } satisfies LiveEvent);
}

export function subscribe(fn: (e: LiveEvent) => void): () => void {
  bus.on("event", fn);
  return () => bus.off("event", fn);
}

export function eventMatches(e: LiveEvent, user: { id: string; role: Role }): boolean {
  return e.userIds.includes(user.id) || e.roles.includes(user.role);
}
