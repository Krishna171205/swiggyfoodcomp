import { describe, expect, it } from "vitest";
import { allowedNextStatuses, checkOrderTransition, isRunningLate, studentCanCancel, unacceptedPastSlot } from "@/lib/order-state";

describe("order state machine", () => {
  it("lets a merchant accept a placed order", () => {
    expect(checkOrderTransition({ from: "placed", to: "accepted", actor: "merchant", fulfilment: "pickup" }).ok).toBe(true);
  });

  it("blocks students from advancing orders", () => {
    const r = checkOrderTransition({ from: "placed", to: "accepted", actor: "student", fulfilment: "pickup" });
    expect(r.ok).toBe(false);
  });

  it("rejects skipping steps", () => {
    expect(checkOrderTransition({ from: "placed", to: "ready", actor: "merchant", fulfilment: "pickup" }).ok).toBe(false);
    expect(checkOrderTransition({ from: "accepted", to: "completed", actor: "admin", fulfilment: "pickup" }).ok).toBe(false);
  });

  it("requires the pickup code to complete a pickup order — even for admins", () => {
    expect(checkOrderTransition({ from: "ready", to: "completed", actor: "admin", fulfilment: "pickup" }).ok).toBe(false);
    expect(checkOrderTransition({ from: "ready", to: "completed", actor: "merchant", fulfilment: "pickup", verified: "pickup_code" }).ok).toBe(true);
  });

  it("requires the delivery OTP to complete a delivery", () => {
    expect(checkOrderTransition({ from: "out_for_delivery", to: "completed", actor: "delivery_partner", fulfilment: "delivery" }).ok).toBe(false);
    expect(checkOrderTransition({ from: "out_for_delivery", to: "completed", actor: "delivery_partner", fulfilment: "delivery", verified: "delivery_otp" }).ok).toBe(true);
    // a pickup code is not an OTP
    expect(checkOrderTransition({ from: "out_for_delivery", to: "completed", actor: "delivery_partner", fulfilment: "delivery", verified: "pickup_code" }).ok).toBe(false);
  });

  it("does not allow pickup orders to go out for delivery", () => {
    expect(checkOrderTransition({ from: "ready", to: "out_for_delivery", actor: "merchant", fulfilment: "pickup", verified: "pickup_code" }).ok).toBe(false);
  });

  it("treats completed and cancelled as terminal", () => {
    expect(checkOrderTransition({ from: "completed", to: "cancelled", actor: "admin", fulfilment: "pickup" }).ok).toBe(false);
    expect(checkOrderTransition({ from: "cancelled", to: "placed", actor: "admin", fulfilment: "pickup" }).ok).toBe(false);
  });

  it("only admins cancel ready orders", () => {
    expect(checkOrderTransition({ from: "ready", to: "cancelled", actor: "merchant", fulfilment: "pickup" }).ok).toBe(false);
    expect(checkOrderTransition({ from: "ready", to: "cancelled", actor: "admin", fulfilment: "pickup" }).ok).toBe(true);
  });

  it("lists next steps per role", () => {
    expect(allowedNextStatuses("accepted", "merchant", "pickup")).toEqual(["preparing", "cancelled"]);
    expect(allowedNextStatuses("placed", "student", "pickup")).toEqual(["cancelled"]);
  });

  it("limits student self-cancel to unaccepted orders inside the window", () => {
    const placed = new Date("2026-12-22T06:00:00Z");
    expect(studentCanCancel("placed", placed, new Date("2026-12-22T06:02:00Z"), 3).ok).toBe(true);
    expect(studentCanCancel("placed", placed, new Date("2026-12-22T06:04:00Z"), 3).ok).toBe(false);
    expect(studentCanCancel("accepted", placed, new Date("2026-12-22T06:01:00Z"), 3).ok).toBe(false);
  });

  it("lets a student cancel an order the outlet never accepted once its slot time arrives", () => {
    const placed = new Date("2026-12-22T06:00:00Z");
    const slot = new Date("2026-12-22T06:30:00Z");
    // Outside the 3-minute window and before the slot: still locked.
    expect(studentCanCancel("placed", placed, new Date("2026-12-22T06:20:00Z"), 3, slot).ok).toBe(false);
    // Slot time reached and still not accepted: free to cancel.
    expect(studentCanCancel("placed", placed, new Date("2026-12-22T06:30:00Z"), 3, slot).ok).toBe(true);
    expect(unacceptedPastSlot("placed", slot, new Date("2026-12-22T09:00:00Z"))).toBe(true);
    // Once the outlet accepts, the late exception no longer applies.
    expect(studentCanCancel("accepted", placed, new Date("2026-12-22T09:00:00Z"), 3, slot).ok).toBe(false);
    expect(unacceptedPastSlot("accepted", slot, new Date("2026-12-22T09:00:00Z"))).toBe(false);
  });

  it("flags kitchen-stage orders as running late after the slot plus grace", () => {
    const slot = new Date("2026-12-22T06:30:00Z");
    expect(isRunningLate("preparing", slot, new Date("2026-12-22T06:31:00Z"))).toBe(false);
    expect(isRunningLate("preparing", slot, new Date("2026-12-22T06:33:00Z"))).toBe(true);
    expect(isRunningLate("placed", slot.toISOString(), new Date("2026-12-22T07:00:00Z"))).toBe(true);
    // Ready, handed over or finished orders are never "late" in the kitchen sense.
    expect(isRunningLate("ready", slot, new Date("2026-12-22T07:00:00Z"))).toBe(false);
    expect(isRunningLate("completed", slot, new Date("2026-12-22T07:00:00Z"))).toBe(false);
    expect(isRunningLate("preparing", null, new Date())).toBe(false);
  });
});
