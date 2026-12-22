import { addMinutes } from "./time";

/**
 * Kitchen rules: preparation-queue risk and Batch Kitchen suggestions.
 * Plain, explainable rules — not machine learning.
 */

export type QueueRisk = "scheduled" | "start_now" | "at_risk" | "late" | "waiting_pickup";

export interface QueueOrder {
  status: string;
  scheduledFor: Date;
  prepMinutes: number;
  readyAt?: Date | null;
}

/** When cooking must start for the order to be ready by its slot. */
export function prepStartBy(o: Pick<QueueOrder, "scheduledFor" | "prepMinutes">): Date {
  return addMinutes(o.scheduledFor, -o.prepMinutes);
}

export function queueRisk(o: QueueOrder, now: Date): QueueRisk {
  const due = o.scheduledFor.getTime();
  const t = now.getTime();
  if (o.status === "ready") return "waiting_pickup";
  if (o.status === "preparing") {
    if (t > due) return "late";
    if (t > due - 2 * 60_000) return "at_risk";
    return "scheduled";
  }
  // placed / accepted: not cooking yet
  const startBy = prepStartBy(o).getTime();
  if (t > due) return "late";
  if (t >= startBy) return "at_risk";
  if (t >= startBy - 5 * 60_000) return "start_now";
  return "scheduled";
}

export const RISK_LABEL: Record<QueueRisk, string> = {
  scheduled: "On schedule",
  start_now: "Start now",
  at_risk: "At risk",
  late: "Late",
  waiting_pickup: "Waiting for pickup",
};

export interface BatchCandidate {
  id: string;
  orderNumber: string;
  scheduledFor: Date;
  items: { key: string; name: string; quantity: number }[];
}

export interface Batch {
  orders: BatchCandidate[];
  windowStart: Date;
  windowEnd: Date;
  combined: { key: string; name: string; quantity: number; orderCount: number }[];
  sharedItemCount: number;
}

/**
 * Group accepted-but-not-started orders whose slots fall inside the same
 * `windowMin` window, up to `maxBatch` orders (the kitchen's concurrent
 * capacity). Orders stay separate — separate receipts, separate tokens;
 * only the cooking is combined. Returns batches of 2+ orders.
 */
export function suggestBatches(orders: BatchCandidate[], windowMin: number, maxBatch: number): Batch[] {
  const sorted = [...orders].sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime());
  const batches: Batch[] = [];
  let i = 0;
  while (i < sorted.length) {
    const start = sorted[i].scheduledFor;
    const group: BatchCandidate[] = [];
    while (i < sorted.length && group.length < Math.max(2, maxBatch) && sorted[i].scheduledFor.getTime() - start.getTime() <= windowMin * 60_000) {
      group.push(sorted[i]);
      i++;
    }
    if (group.length >= 2) {
      const map = new Map<string, { key: string; name: string; quantity: number; orderCount: number }>();
      for (const o of group) {
        const seen = new Set<string>();
        for (const it of o.items) {
          const cur = map.get(it.key) ?? { key: it.key, name: it.name, quantity: 0, orderCount: 0 };
          cur.quantity += it.quantity;
          if (!seen.has(it.key)) {
            cur.orderCount += 1;
            seen.add(it.key);
          }
          map.set(it.key, cur);
        }
      }
      const combined = [...map.values()].sort((a, b) => b.quantity - a.quantity);
      batches.push({
        orders: group,
        windowStart: start,
        windowEnd: group[group.length - 1].scheduledFor,
        combined,
        sharedItemCount: combined.filter((c) => c.orderCount > 1).length,
      });
    }
  }
  return batches;
}
