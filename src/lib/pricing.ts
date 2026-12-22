import { round2 } from "./money";

/**
 * Price calculation. The server calls these with prices it has just read
 * from the database; nothing the browser sends is trusted for money. The
 * client uses the same functions only to preview totals.
 */

export function unitPrice(basePrice: number, variantPrice: number | null | undefined, addonPrices: number[]): number {
  const base = variantPrice ?? basePrice;
  return round2(base + addonPrices.reduce((a, b) => a + b, 0));
}

export function lineTotal(unit: number, quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a positive whole number");
  return round2(unit * quantity);
}

export interface PromotionRule {
  id: string;
  code: string;
  title: string;
  discountType: "percent" | "flat";
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number;
  startsAt: Date;
  endsAt: Date | null;
  isActive: boolean;
  usageLimitTotal: number | null;
  usageLimitPerUser: number;
  campusId: string | null;
  outletId: string | null;
  usedTotal: number;
  usedByUser: number;
}

export interface PromotionContext {
  subtotal: number;
  campusId: string;
  outletId: string;
  now: Date;
}

export type PromotionResult = { ok: true; discount: number } | { ok: false; reason: string };

export function evaluatePromotion(p: PromotionRule, ctx: PromotionContext): PromotionResult {
  if (!p.isActive) return { ok: false, reason: "This offer is no longer active." };
  if (ctx.now < p.startsAt) return { ok: false, reason: "This offer hasn't started yet." };
  if (p.endsAt && ctx.now >= p.endsAt) return { ok: false, reason: "This offer has expired." };
  if (p.campusId && p.campusId !== ctx.campusId) return { ok: false, reason: "This offer isn't valid on your campus." };
  if (p.outletId && p.outletId !== ctx.outletId) return { ok: false, reason: "This offer isn't valid at this outlet." };
  if (p.usageLimitTotal != null && p.usedTotal >= p.usageLimitTotal) return { ok: false, reason: "This offer has been fully redeemed." };
  if (p.usedByUser >= p.usageLimitPerUser) {
    return { ok: false, reason: p.usageLimitPerUser === 1 ? "You've already used this offer." : `You've used this offer ${p.usageLimitPerUser} times already.` };
  }
  if (ctx.subtotal < p.minOrderValue) return { ok: false, reason: `Add items worth ₹${round2(p.minOrderValue - ctx.subtotal)} more to use this offer.` };
  let discount = p.discountType === "percent" ? (ctx.subtotal * p.discountValue) / 100 : p.discountValue;
  if (p.maxDiscount != null) discount = Math.min(discount, p.maxDiscount);
  discount = Math.min(discount, ctx.subtotal);
  return { ok: true, discount: round2(discount) };
}

export interface TotalsInput {
  subtotal: number;
  packagingFee: number;
  serviceFee: number;
  deliveryFee: number;
  taxRatePct: number;
  promoDiscount: number;
  mealPass: { active: boolean; pct: number; maxDiscount: number };
  coins: { available: number; use: boolean; maxRedeemPct: number };
}

export interface Totals {
  subtotal: number;
  promoDiscount: number;
  mealPassDiscount: number;
  packagingFee: number;
  serviceFee: number;
  deliveryFee: number;
  tax: number;
  coinsRedeemed: number;
  total: number;
  savings: number;
}

export function computeTotals(i: TotalsInput): Totals {
  const subtotal = round2(i.subtotal);
  const promoDiscount = round2(Math.min(Math.max(0, i.promoDiscount), subtotal));
  const afterPromo = subtotal - promoDiscount;
  const mealPassDiscount = i.mealPass.active ? round2(Math.min((afterPromo * i.mealPass.pct) / 100, i.mealPass.maxDiscount, afterPromo)) : 0;
  const taxable = round2(afterPromo - mealPassDiscount);
  const tax = round2((taxable * i.taxRatePct) / 100);
  // Meal Pass members don't pay the platform service fee.
  const serviceFee = i.mealPass.active ? 0 : round2(i.serviceFee);
  const packagingFee = round2(i.packagingFee);
  const deliveryFee = round2(i.deliveryFee);
  const maxCoins = Math.floor((taxable * i.coins.maxRedeemPct) / 100);
  const coinsRedeemed = i.coins.use ? Math.max(0, Math.min(Math.floor(i.coins.available), maxCoins)) : 0;
  const total = round2(Math.max(0, taxable + tax + packagingFee + serviceFee + deliveryFee - coinsRedeemed));
  const savings = round2(promoDiscount + mealPassDiscount + coinsRedeemed + (i.mealPass.active ? round2(i.serviceFee) : 0));
  return { subtotal, promoDiscount, mealPassDiscount, packagingFee, serviceFee, deliveryFee, tax, coinsRedeemed, total, savings };
}

/** Coins earned on a completed order (on the amount actually paid for food). */
export function coinsEarned(subtotalAfterDiscounts: number, earnPct: number): number {
  return Math.max(0, Math.floor((subtotalAfterDiscounts * earnPct) / 100));
}

/** Delivery partner earnings for a job (demo economics). */
export function partnerEarnings(basePay: number, deliveryFee: number, distanceM: number): number {
  return round2(basePay + deliveryFee * 0.5 + Math.round(distanceM / 100) * 1);
}

/** Platform take on an order: commission on food + service fee + delivery fee margin (estimate). */
export function platformRevenueEstimate(o: { subtotal: number; discount: number; serviceFee: number; deliveryFee: number; commissionPct: number; partnerPay: number }): number {
  const food = Math.max(0, o.subtotal - o.discount);
  return round2((food * o.commissionPct) / 100 + o.serviceFee + Math.max(0, o.deliveryFee - o.partnerPay));
}
