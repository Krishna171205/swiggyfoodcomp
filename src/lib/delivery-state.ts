import type { DeliveryStatus } from "./constants";

/**
 * Delivery assignment lifecycle.
 *
 *   assigned ─► accepted ─► at_merchant ─► picked_up ─► en_route ─► at_customer ─► delivered
 *      │            │            │                         │             │
 *      ├► declined  │            │                         └► failed     └► failed
 *      └► cancelled ┴► cancelled ┴► cancelled (admin, before pickup only)
 *
 * picked_up is reachable only through the merchant handoff (merchant or admin
 * validates the pickup code). delivered only through a valid student OTP.
 */
type Actor = "delivery_partner" | "merchant" | "admin" | "system";

interface Rule {
  to: DeliveryStatus;
  by: Actor[];
  requires?: "handoff_code" | "delivery_otp" | "reason";
}

const RULES: Record<DeliveryStatus, Rule[]> = {
  assigned: [
    { to: "accepted", by: ["delivery_partner"] },
    { to: "declined", by: ["delivery_partner"], requires: "reason" },
    { to: "cancelled", by: ["admin", "system"], requires: "reason" },
  ],
  accepted: [
    { to: "at_merchant", by: ["delivery_partner"] },
    { to: "picked_up", by: ["merchant", "admin"], requires: "handoff_code" },
    { to: "cancelled", by: ["admin", "system"], requires: "reason" },
  ],
  at_merchant: [
    { to: "picked_up", by: ["merchant", "admin"], requires: "handoff_code" },
    { to: "cancelled", by: ["admin", "system"], requires: "reason" },
  ],
  picked_up: [{ to: "en_route", by: ["delivery_partner"] }],
  en_route: [
    { to: "at_customer", by: ["delivery_partner"] },
    { to: "failed", by: ["delivery_partner", "admin"], requires: "reason" },
  ],
  at_customer: [
    { to: "delivered", by: ["delivery_partner"], requires: "delivery_otp" },
    { to: "failed", by: ["delivery_partner", "admin"], requires: "reason" },
  ],
  delivered: [],
  declined: [],
  cancelled: [],
  failed: [],
};

export const LIVE_DELIVERY_STATUSES: DeliveryStatus[] = ["assigned", "accepted", "at_merchant", "picked_up", "en_route", "at_customer"];
export const PARTNER_BUSY_STATUSES: DeliveryStatus[] = ["accepted", "at_merchant", "picked_up", "en_route", "at_customer"];
export const TERMINAL_DELIVERY_STATUSES: DeliveryStatus[] = ["delivered", "declined", "cancelled", "failed"];

export interface DeliveryTransitionCheck {
  from: DeliveryStatus;
  to: DeliveryStatus;
  actor: Actor;
  handoffVerified?: boolean;
  otpVerified?: boolean;
  reason?: string | null;
}

export function checkDeliveryTransition(c: DeliveryTransitionCheck): { ok: true } | { ok: false; reason: string } {
  if (TERMINAL_DELIVERY_STATUSES.includes(c.from)) return { ok: false, reason: `This delivery is already ${c.from}.` };
  const rule = RULES[c.from].find((r) => r.to === c.to);
  if (!rule) return { ok: false, reason: `Can't move a delivery from "${c.from}" to "${c.to}".` };
  if (!rule.by.includes(c.actor)) return { ok: false, reason: "You're not allowed to make this delivery change." };
  if (rule.requires === "handoff_code" && !c.handoffVerified) return { ok: false, reason: "The outlet must confirm handoff with the pickup code." };
  if (rule.requires === "delivery_otp" && !c.otpVerified) return { ok: false, reason: "Enter the customer's delivery OTP to complete." };
  if (rule.requires === "reason" && !c.reason?.trim()) return { ok: false, reason: "Please give a reason." };
  return { ok: true };
}

export function nextPartnerStep(status: DeliveryStatus): DeliveryStatus | null {
  switch (status) {
    case "assigned":
      return "accepted";
    case "accepted":
      return "at_merchant";
    case "picked_up":
      return "en_route";
    case "en_route":
      return "at_customer";
    case "at_customer":
      return "delivered";
    default:
      return null;
  }
}

export const DELIVERY_TIMESTAMP_COLUMN: Partial<Record<DeliveryStatus, string>> = {
  accepted: "accepted_at",
  at_merchant: "at_merchant_at",
  picked_up: "picked_up_at",
  en_route: "en_route_at",
  at_customer: "at_customer_at",
  delivered: "delivered_at",
};

export const DELIVERY_FLOW: DeliveryStatus[] = ["assigned", "accepted", "at_merchant", "picked_up", "en_route", "at_customer", "delivered"];

/** Campus map units are 0..100; the demo campus is ~1.2 km across. */
export const METRES_PER_MAP_UNIT = 12;
export function mapDistanceMetres(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.round(Math.hypot(a.x - b.x, a.y - b.y) * METRES_PER_MAP_UNIT);
}
