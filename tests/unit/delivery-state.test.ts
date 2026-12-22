import { describe, expect, it } from "vitest";
import { checkDeliveryTransition, mapDistanceMetres, nextPartnerStep } from "@/lib/delivery-state";

describe("delivery state machine", () => {
  it("walks the happy path with the right actors and proofs", () => {
    expect(checkDeliveryTransition({ from: "assigned", to: "accepted", actor: "delivery_partner" }).ok).toBe(true);
    expect(checkDeliveryTransition({ from: "accepted", to: "at_merchant", actor: "delivery_partner" }).ok).toBe(true);
    expect(checkDeliveryTransition({ from: "at_merchant", to: "picked_up", actor: "merchant", handoffVerified: true }).ok).toBe(true);
    expect(checkDeliveryTransition({ from: "picked_up", to: "en_route", actor: "delivery_partner" }).ok).toBe(true);
    expect(checkDeliveryTransition({ from: "en_route", to: "at_customer", actor: "delivery_partner" }).ok).toBe(true);
    expect(checkDeliveryTransition({ from: "at_customer", to: "delivered", actor: "delivery_partner", otpVerified: true }).ok).toBe(true);
  });

  it("partners can't mark themselves as picked up", () => {
    expect(checkDeliveryTransition({ from: "at_merchant", to: "picked_up", actor: "delivery_partner", handoffVerified: true }).ok).toBe(false);
  });

  it("pickup needs the merchant handoff code", () => {
    expect(checkDeliveryTransition({ from: "at_merchant", to: "picked_up", actor: "merchant" }).ok).toBe(false);
  });

  it("delivery needs the OTP", () => {
    expect(checkDeliveryTransition({ from: "at_customer", to: "delivered", actor: "delivery_partner" }).ok).toBe(false);
  });

  it("declines and failures need a reason", () => {
    expect(checkDeliveryTransition({ from: "assigned", to: "declined", actor: "delivery_partner" }).ok).toBe(false);
    expect(checkDeliveryTransition({ from: "assigned", to: "declined", actor: "delivery_partner", reason: "Too far" }).ok).toBe(true);
    expect(checkDeliveryTransition({ from: "en_route", to: "failed", actor: "delivery_partner", reason: " " }).ok).toBe(false);
  });

  it("can't cancel after pickup", () => {
    expect(checkDeliveryTransition({ from: "picked_up", to: "cancelled", actor: "admin", reason: "x" }).ok).toBe(false);
  });

  it("knows the partner's next step", () => {
    expect(nextPartnerStep("accepted")).toBe("at_merchant");
    expect(nextPartnerStep("picked_up")).toBe("en_route");
    expect(nextPartnerStep("delivered")).toBeNull();
  });

  it("computes simulated map distance", () => {
    expect(mapDistanceMetres({ x: 0, y: 0 }, { x: 30, y: 40 })).toBe(600);
  });
});
