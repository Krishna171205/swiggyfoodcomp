import { describe, expect, it } from "vitest";
import { computeTotals, evaluatePromotion, lineTotal, unitPrice, type PromotionRule } from "@/lib/pricing";

const promo = (p: Partial<PromotionRule> = {}): PromotionRule => ({
  id: "p", code: "LUNCH20", title: "20% off", discountType: "percent", discountValue: 20, maxDiscount: 60, minOrderValue: 149,
  startsAt: new Date("2026-12-01T00:00:00Z"), endsAt: new Date("2027-01-01T00:00:00Z"), isActive: true, usageLimitTotal: null,
  usageLimitPerUser: 1, campusId: null, outletId: null, usedTotal: 0, usedByUser: 0, ...p,
});
const ctx = { subtotal: 400, campusId: "c", outletId: "o", now: new Date("2026-12-22T06:00:00Z") };

describe("pricing", () => {
  it("prices variants and add-ons from the menu", () => {
    expect(unitPrice(149, 199, [30, 20])).toBe(249);
    expect(unitPrice(149, null, [])).toBe(149);
    expect(lineTotal(249, 3)).toBe(747);
  });

  it("rejects zero, negative and fractional quantities", () => {
    expect(() => lineTotal(100, 0)).toThrow();
    expect(() => lineTotal(100, -2)).toThrow();
    expect(() => lineTotal(100, 1.5)).toThrow();
  });
});

describe("promotions", () => {
  it("applies a percent discount with a cap", () => {
    expect(evaluatePromotion(promo(), ctx)).toEqual({ ok: true, discount: 60 });
    expect(evaluatePromotion(promo({ maxDiscount: null }), ctx)).toEqual({ ok: true, discount: 80 });
  });

  it("never discounts more than the subtotal", () => {
    expect(evaluatePromotion(promo({ discountType: "flat", discountValue: 500, minOrderValue: 0, maxDiscount: null }), ctx)).toEqual({ ok: true, discount: 400 });
  });

  it("rejects expired, inactive, not-yet-started and exhausted codes", () => {
    expect(evaluatePromotion(promo({ endsAt: new Date("2026-12-20T00:00:00Z") }), ctx).ok).toBe(false);
    expect(evaluatePromotion(promo({ isActive: false }), ctx).ok).toBe(false);
    expect(evaluatePromotion(promo({ startsAt: new Date("2026-12-23T00:00:00Z") }), ctx).ok).toBe(false);
    expect(evaluatePromotion(promo({ usageLimitTotal: 10, usedTotal: 10 }), ctx).ok).toBe(false);
    expect(evaluatePromotion(promo({ usedByUser: 1 }), ctx).ok).toBe(false);
  });

  it("enforces minimum order and outlet scope", () => {
    const r = evaluatePromotion(promo(), { ...ctx, subtotal: 100 });
    expect(r.ok).toBe(false);
    expect(evaluatePromotion(promo({ outletId: "other" }), ctx).ok).toBe(false);
  });
});

describe("totals", () => {
  const base = { subtotal: 300, packagingFee: 10, serviceFee: 5, deliveryFee: 0, taxRatePct: 5, promoDiscount: 0, mealPass: { active: false, pct: 10, maxDiscount: 40 }, coins: { available: 0, use: false, maxRedeemPct: 20 } };

  it("adds tax on food and fees", () => {
    const t = computeTotals(base);
    expect(t.tax).toBe(15);
    expect(t.total).toBe(330);
  });

  it("applies Meal Pass after the promo, waives the service fee", () => {
    const t = computeTotals({ ...base, promoDiscount: 50, mealPass: { active: true, pct: 10, maxDiscount: 40 } });
    expect(t.mealPassDiscount).toBe(25);
    expect(t.serviceFee).toBe(0);
    expect(t.tax).toBe(11.25);
    expect(t.total).toBe(246.25);
    expect(t.savings).toBe(80);
  });

  it("caps coin redemption", () => {
    const t = computeTotals({ ...base, coins: { available: 500, use: true, maxRedeemPct: 20 } });
    expect(t.coinsRedeemed).toBe(60);
    expect(computeTotals({ ...base, coins: { available: 500, use: false, maxRedeemPct: 20 } }).coinsRedeemed).toBe(0);
  });

  it("never goes negative and ignores negative promo input", () => {
    expect(computeTotals({ ...base, promoDiscount: -100 }).promoDiscount).toBe(0);
    expect(computeTotals({ ...base, promoDiscount: 10_000 }).total).toBeGreaterThanOrEqual(0);
  });
});
