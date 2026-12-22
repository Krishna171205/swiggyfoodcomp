import { describe, expect, it } from "vitest";
import { alternativeSlots, buildSlots, isBookable, outletOpenState, withinHours, type SlotConfig } from "@/lib/slots";

const cfg: SlotConfig = { intervalMin: 10, maxPerSlot: 4, prepMinutes: 12, bufferMin: 5, workloadDelayMin: 0, horizonMin: 120 };
const now = new Date("2026-12-22T06:33:00Z"); // 12:03 IST

describe("Smart Slots", () => {
  it("starts at the first interval after prep + buffer", () => {
    const slots = buildSlots({ now, config: cfg, hours: null, relaxHours: true, booked: [] });
    // 06:33 + 17 min = 06:50 → already aligned
    expect(slots[0].start.toISOString()).toBe("2026-12-22T06:50:00.000Z");
    expect(slots[0].recommended).toBe(true);
    expect(slots.every((s) => s.capacity === 4)).toBe(true);
  });

  it("pushes slots later when the kitchen is saturated", () => {
    const slots = buildSlots({ now, config: { ...cfg, workloadDelayMin: 6 }, hours: null, relaxHours: true, booked: [] });
    expect(slots[0].start.toISOString()).toBe("2026-12-22T07:00:00.000Z");
  });

  it("marks full, filling and blocked slots from real bookings and recommends the next open one", () => {
    const t = (iso: string) => new Date(iso);
    const slots = buildSlots({
      now, config: cfg, hours: null, relaxHours: true,
      booked: [
        { slotStart: t("2026-12-22T06:50:00Z"), booked: 4, capacity: 4, blocked: false },
        { slotStart: t("2026-12-22T07:00:00Z"), booked: 0, capacity: 4, blocked: true },
        { slotStart: t("2026-12-22T07:10:00Z"), booked: 3, capacity: 4, blocked: false },
      ],
    });
    expect(slots[0].status).toBe("full");
    expect(slots[1].status).toBe("blocked");
    expect(slots[1].available).toBe(0);
    expect(slots[2].status).toBe("filling");
    expect(slots[2].recommended).toBe(true);
    expect(isBookable(slots[0])).toBe(false);
  });

  it("suggests nearby alternatives when a slot is full", () => {
    const slots = buildSlots({ now, config: cfg, hours: null, relaxHours: true, booked: [{ slotStart: new Date("2026-12-22T07:00:00Z"), booked: 4, capacity: 4, blocked: false }] });
    const alts = alternativeSlots(slots, new Date("2026-12-22T07:00:00Z"), 2);
    expect(alts.map((s) => s.start.toISOString())).toEqual(["2026-12-22T06:50:00.000Z", "2026-12-22T07:10:00.000Z"]);
  });

  it("respects opening hours unless relaxed", () => {
    const hours = { opens: "08:00", closes: "12:20", isClosed: false };
    const strict = buildSlots({ now, config: cfg, hours, relaxHours: false, booked: [] });
    expect(strict.length).toBe(0); // first slot 12:20 IST = closing time
    const relaxed = buildSlots({ now, config: cfg, hours, relaxHours: true, booked: [] });
    expect(relaxed.length).toBeGreaterThan(0);
  });

  it("handles overnight hours", () => {
    const night = { opens: "20:00", closes: "04:00", isClosed: false };
    expect(withinHours(23 * 60, night)).toBe(true);
    expect(withinHours(2 * 60, night)).toBe(true);
    expect(withinHours(12 * 60, night)).toBe(false);
  });

  it("reports manual closures before hours", () => {
    const s = outletOpenState({ now, status: "active", isAcceptingOrders: false, closedUntil: null, hours: null, relaxHours: true });
    expect(s.acceptingNow).toBe(false);
    const t = outletOpenState({ now, status: "active", isAcceptingOrders: true, closedUntil: new Date(now.getTime() + 30 * 60_000), hours: null, relaxHours: true });
    expect(t.tone).toBe("paused");
  });
});
