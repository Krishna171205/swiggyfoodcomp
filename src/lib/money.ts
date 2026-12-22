/** Money helpers. Amounts are INR rupees with paise precision. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const inrWhole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** ₹1,234 or ₹1,234.50 */
export const inr = (n: number) => {
  const v = round2(n);
  return `₹${(Number.isInteger(v) ? inrWhole : inrPaise).format(v)}`;
};
/** ₹1.2L style for KPI tiles */
export const inrCompactFmt = (n: number) => `₹${inrCompact.format(n)}`;

export const pct = (n: number, digits = 1) => `${(Number.isFinite(n) ? n : 0).toFixed(digits)}%`;
