import type { Fulfilment, OrderStatus, Role } from "./constants";

/**
 * Order lifecycle. Every status change in the system goes through
 * `checkOrderTransition`, on the server, inside the same transaction that
 * writes the change. The table below is the single source of truth.
 *
 *   placed ─► accepted ─► preparing ─► ready ─► completed            (pickup: QR scan)
 *                                         └──► out_for_delivery ─► completed (delivery: OTP)
 *   placed/accepted/preparing/ready/out_for_delivery ─► cancelled  (by role, see below)
 *   out_for_delivery ─► ready   (delivery failed: food returned, awaiting re-dispatch)
 */
export type TransitionActor = Role | "system";

interface Rule {
  to: OrderStatus;
  by: TransitionActor[];
  fulfilment?: Fulfilment;
  /** Only reachable through a verified code (QR scan / delivery OTP), never a plain button. */
  requiresVerification?: "pickup_code" | "delivery_otp";
}

const RULES: Record<OrderStatus, Rule[]> = {
  placed: [
    { to: "accepted", by: ["merchant", "admin"] },
    { to: "cancelled", by: ["student", "merchant", "admin", "system"] },
  ],
  accepted: [
    { to: "preparing", by: ["merchant", "admin"] },
    { to: "cancelled", by: ["merchant", "admin", "system"] },
  ],
  preparing: [
    { to: "ready", by: ["merchant", "admin"] },
    { to: "cancelled", by: ["merchant", "admin"] },
  ],
  ready: [
    { to: "completed", by: ["merchant", "admin"], fulfilment: "pickup", requiresVerification: "pickup_code" },
    { to: "out_for_delivery", by: ["merchant", "admin"], fulfilment: "delivery", requiresVerification: "pickup_code" },
    { to: "cancelled", by: ["admin"] },
  ],
  out_for_delivery: [
    { to: "completed", by: ["delivery_partner"], fulfilment: "delivery", requiresVerification: "delivery_otp" },
    { to: "ready", by: ["delivery_partner", "admin", "system"], fulfilment: "delivery" },
    { to: "cancelled", by: ["admin"] },
  ],
  completed: [],
  cancelled: [],
};

export const TERMINAL_STATUSES: OrderStatus[] = ["completed", "cancelled"];
export const ACTIVE_STATUSES: OrderStatus[] = ["placed", "accepted", "preparing", "ready", "out_for_delivery"];

export interface TransitionCheck {
  from: OrderStatus;
  to: OrderStatus;
  actor: TransitionActor;
  fulfilment: Fulfilment;
  /** Set when the caller has verified a QR/short code or OTP for this transition. */
  verified?: "pickup_code" | "delivery_otp";
}

export type TransitionResult = { ok: true } | { ok: false; reason: string };

export function checkOrderTransition(c: TransitionCheck): TransitionResult {
  if (c.from === c.to) return { ok: false, reason: `Order is already ${statusLabel(c.to, c.fulfilment).toLowerCase()}.` };
  if (TERMINAL_STATUSES.includes(c.from)) {
    return { ok: false, reason: `Order is already ${c.from} and can't change.` };
  }
  const rule = RULES[c.from].find((r) => r.to === c.to && (!r.fulfilment || r.fulfilment === c.fulfilment));
  if (!rule) return { ok: false, reason: `Can't move an order from "${c.from}" to "${c.to}".` };
  if (!rule.by.includes(c.actor)) return { ok: false, reason: `A ${c.actor.replace("_", " ")} can't make this change.` };
  if (rule.requiresVerification && c.verified !== rule.requiresVerification) {
    return {
      ok: false,
      reason: rule.requiresVerification === "pickup_code" ? "Scan or enter the pickup code to hand this order over." : "The delivery OTP must be verified to complete this order.",
    };
  }
  return { ok: true };
}

/** Next statuses a given actor could move this order to (for rendering action buttons). */
export function allowedNextStatuses(from: OrderStatus, actor: TransitionActor, fulfilment: Fulfilment): OrderStatus[] {
  return RULES[from].filter((r) => r.by.includes(actor) && (!r.fulfilment || r.fulfilment === fulfilment)).map((r) => r.to);
}

export function statusLabel(status: OrderStatus, fulfilment: Fulfilment): string {
  switch (status) {
    case "placed":
      return "Order placed";
    case "accepted":
      return "Accepted";
    case "preparing":
      return "Preparing";
    case "ready":
      return fulfilment === "pickup" ? "Ready for pickup" : "Ready for dispatch";
    case "out_for_delivery":
      return "Out for delivery";
    case "completed":
      return fulfilment === "pickup" ? "Collected" : "Delivered";
    case "cancelled":
      return "Cancelled";
  }
}

/** The ordered steps the student tracker draws for this fulfilment. */
export function trackerSteps(fulfilment: Fulfilment): OrderStatus[] {
  return fulfilment === "pickup"
    ? ["placed", "accepted", "preparing", "ready", "completed"]
    : ["placed", "accepted", "preparing", "ready", "out_for_delivery", "completed"];
}

/** The outlet never accepted the order and its slot time has already arrived. */
export function unacceptedPastSlot(status: OrderStatus, scheduledFor: Date | string | null | undefined, now: Date): boolean {
  if (status !== "placed" || !scheduledFor) return false;
  const slot = new Date(scheduledFor).getTime();
  return Number.isFinite(slot) && now.getTime() >= slot;
}

/** Grace period before an order still in the kitchen counts as running late. */
export const LATE_GRACE_MIN = 2;

/** Still with the kitchen (placed, accepted or preparing) after its slot time plus a short grace period. */
export function isRunningLate(status: OrderStatus, scheduledFor: Date | string | null | undefined, now: Date): boolean {
  if (!scheduledFor || !["placed", "accepted", "preparing"].includes(status)) return false;
  const slot = new Date(scheduledFor).getTime();
  return Number.isFinite(slot) && now.getTime() > slot + LATE_GRACE_MIN * 60_000;
}

/**
 * Whether a student may cancel on their own right now: within the self-cancel
 * window, or at any time if the outlet still hasn't accepted by the slot time
 * (so an order can't get stuck waiting on an unresponsive outlet).
 */
export function studentCanCancel(status: OrderStatus, placedAt: Date, now: Date, windowMinutes: number, scheduledFor?: Date | string | null): TransitionResult {
  if (status !== "placed") return { ok: false, reason: "The outlet has already accepted this order. Contact support to cancel." };
  if (unacceptedPastSlot(status, scheduledFor, now)) return { ok: true };
  const mins = (now.getTime() - placedAt.getTime()) / 60_000;
  if (mins > windowMinutes) return { ok: false, reason: `Self-cancellation is open for ${windowMinutes} minutes after ordering.` };
  return { ok: true };
}

/** Column that stores when the order entered a status. */
export const STATUS_TIMESTAMP_COLUMN: Partial<Record<OrderStatus, string>> = {
  accepted: "accepted_at",
  preparing: "preparing_at",
  ready: "ready_at",
  out_for_delivery: "out_for_delivery_at",
  completed: "completed_at",
  cancelled: "cancelled_at",
};
