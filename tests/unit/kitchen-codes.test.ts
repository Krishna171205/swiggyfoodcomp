import { describe, expect, it } from "vitest";
import { queueRisk, suggestBatches } from "@/lib/kitchen";
import { newOtp, newPickupToken, newShortCode, parsePickupInput, qrPayload } from "@/lib/codes";

const at = (min: number) => new Date(Date.UTC(2026, 11, 22, 7, min));

describe("prep queue risk", () => {
  const now = at(0);
  it("flags orders that should start now, are at risk, or late", () => {
    expect(queueRisk({ status: "accepted", scheduledFor: at(40), prepMinutes: 10 }, now)).toBe("scheduled");
    expect(queueRisk({ status: "accepted", scheduledFor: at(14), prepMinutes: 10 }, now)).toBe("start_now");
    expect(queueRisk({ status: "accepted", scheduledFor: at(8), prepMinutes: 10 }, now)).toBe("at_risk");
    expect(queueRisk({ status: "preparing", scheduledFor: at(-1), prepMinutes: 10 }, now)).toBe("late");
    expect(queueRisk({ status: "ready", scheduledFor: at(-5), prepMinutes: 10 }, now)).toBe("waiting_pickup");
  });
});

describe("Batch Kitchen", () => {
  const o = (id: string, min: number, items: [string, number][]) => ({ id, orderNumber: id, scheduledFor: at(min), items: items.map(([k, q]) => ({ key: k, name: k, quantity: q })) });
  it("groups orders inside the window and combines quantities", () => {
    const b = suggestBatches([o("A", 0, [["latte", 1]]), o("B", 5, [["latte", 2], ["brownie", 1]]), o("C", 30, [["latte", 1]])], 10, 6);
    expect(b).toHaveLength(1);
    expect(b[0].orders.map((x) => x.id)).toEqual(["A", "B"]);
    expect(b[0].combined.find((c) => c.key === "latte")).toMatchObject({ quantity: 3, orderCount: 2 });
    expect(b[0].sharedItemCount).toBe(1);
  });
  it("never suggests a batch of one and respects the batch size", () => {
    expect(suggestBatches([o("A", 0, [["x", 1]])], 10, 6)).toHaveLength(0);
    const b = suggestBatches([o("A", 0, [["x", 1]]), o("B", 1, [["x", 1]]), o("C", 2, [["x", 1]])], 10, 2);
    expect(b[0].orders).toHaveLength(2);
  });
});

describe("codes", () => {
  it("generates readable, unguessable codes", () => {
    expect(newShortCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(newOtp()).toMatch(/^\d{4}$/);
    expect(newPickupToken().length).toBeGreaterThanOrEqual(32);
  });
  it("parses QR payloads, short codes and raw tokens", () => {
    const tok = newPickupToken();
    expect(parsePickupInput(qrPayload(tok))).toEqual({ kind: "token", value: tok });
    expect(parsePickupInput(" ab3-k7q ")).toEqual({ kind: "short", value: "AB3K7Q" });
    expect(parsePickupInput("hello")).toBeNull();
    expect(parsePickupInput("")).toBeNull();
  });
});
