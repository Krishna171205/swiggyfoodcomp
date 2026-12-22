import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowRight, ShoppingBag, Store } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { getCart } from "@/server/services/cart";
import { quote } from "@/server/services/checkout";
import { CartLines } from "@/components/student/cart-lines";
import { ClearCartButton } from "@/components/student/clear-cart-button";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const ctx = await studentContext();
  if (!ctx.student) redirect("/login?next=/cart");
  const cart = await getCart(ctx.db, ctx.student.id);

  if (!cart || !cart.lines.length) {
    return (
      <div className="mx-auto max-w-xl pt-6">
        <EmptyState
          icon={<ShoppingBag />}
          title="Your cart is empty"
          body="Add something from a campus outlet. Your cart holds items from one outlet at a time, so each order gets its own pickup slot."
          action={<Link href="/explore" className={buttonClass("primary", "md")}>Browse outlets</Link>}
        />
      </div>
    );
  }

  // A real server-side estimate (pickup pricing). Delivery fees and promos are applied at checkout.
  const estimate = cart.outlet.supportsPickup ? await quote(ctx.db, ctx.student, { fulfilment: "pickup" }).catch(() => null) : null;
  const blocked = cart.issues.length > 0;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card sm:p-6">
        <h1 className="sr-only">Your cart</h1>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Your order from</p>
            <Link href={`/outlets/${cart.outlet.slug}`} className="inline-flex items-center gap-1.5 font-display text-xl font-semibold text-ink-900 hover:text-brand-700">
              <Store className="size-5 text-brand-600" /> {cart.outlet.name}
            </Link>
          </div>
          <ClearCartButton />
        </div>
        {blocked ? (
          <ul className="mt-4 space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {cart.issues.map((i) => (
              <li key={i} className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {i}
              </li>
            ))}
          </ul>
        ) : null}
        <CartLines lines={cart.lines} />
        <Link href={`/outlets/${cart.outlet.slug}`} className="mt-2 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700">
          + Add more from {cart.outlet.name}
        </Link>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Bill estimate</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <Row label={`Items (${cart.itemCount})`} value={inr(cart.subtotal)} />
            {estimate ? (
              <>
                {estimate.totals.packagingFee > 0 ? <Row label="Packaging" value={inr(estimate.totals.packagingFee)} /> : null}
                {estimate.totals.mealPassDiscount > 0 ? <Row label="Meal Pass" value={`−${inr(estimate.totals.mealPassDiscount)}`} tone="good" /> : null}
                <Row label="Platform fee" value={estimate.totals.serviceFee > 0 ? inr(estimate.totals.serviceFee) : "Free"} />
                <Row label="Taxes" value={inr(estimate.totals.tax)} />
                <div className="border-t border-dashed border-sand-dark pt-2">
                  <Row label={<b>Pickup total</b>} value={<b>{inr(estimate.totals.total)}</b>} />
                </div>
              </>
            ) : (
              <p className="text-xs text-ink-500">Fees and taxes are calculated at checkout.</p>
            )}
          </dl>
          <p className="mt-3 text-xs text-ink-500">Promo codes, coins and campus delivery fees are applied on the next step. Prices are always re-checked on the server.</p>
          {blocked ? (
            <span className={buttonClass("primary", "lg", "mt-4 w-full pointer-events-none opacity-50")} aria-disabled>Fix the issues above to continue</span>
          ) : (
            <Link href="/checkout" className={buttonClass("primary", "lg", "mt-4 w-full")}>
              Choose slot & pay <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
        <p className="px-1 text-xs text-ink-400">Ready in about {cart.maxPrepMinutes} min after the kitchen starts — the slowest item sets the pace.</p>
      </aside>
    </div>
  );
}

function Row({ label, value, tone }: { label: React.ReactNode; value: React.ReactNode; tone?: "good" }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-ink-600">{label}</dt>
      <dd className={tone === "good" ? "font-semibold text-leaf-700 tabular" : "tabular text-ink-900"}>{value}</dd>
    </div>
  );
}
