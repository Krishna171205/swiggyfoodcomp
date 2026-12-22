import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { checkoutContext, quote, type Quote } from "@/server/services/checkout";
import { AppError } from "@/server/errors";
import { CheckoutForm } from "@/components/student/checkout-form";
import type { Fulfilment } from "@/lib/constants";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const ctx = await studentContext();
  if (!ctx.student) redirect("/login?next=/checkout");
  const c = await checkoutContext(ctx.db, ctx.student);
  if (!c) redirect("/cart");
  if (c.cart.issues.length) redirect("/cart");

  const fulfilment: Fulfilment = c.cart.outlet.supportsPickup ? "pickup" : "delivery";
  const locationId = c.deliveryOptions.find((o) => o.eligible)?.locationId ?? null;
  let initialQuote: Quote | null = null;
  let quoteError: string | null = null;
  try {
    initialQuote = await quote(ctx.db, ctx.student, { fulfilment, deliveryLocationId: fulfilment === "delivery" ? locationId : null });
  } catch (e) {
    quoteError = e instanceof AppError ? e.message : "Couldn't price your cart. Refresh to try again.";
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/cart" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900">
          <ArrowLeft className="size-4" /> Back to cart
        </Link>
        <h1 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">Checkout</h1>
      </div>
      <CheckoutForm
        outlet={{ name: c.cart.outlet.name, slug: c.cart.outlet.slug, acceptsCash: c.cart.outlet.acceptsCash, supportsPickup: c.cart.outlet.supportsPickup }}
        lines={c.cart.lines.map((l) => ({
          id: l.id, name: l.name, quantity: l.quantity, lineTotal: l.lineTotal,
          detail: [l.variant?.name, ...l.addons.map((a) => a.name)].filter(Boolean).join(", ") || null,
        }))}
        board={c.board}
        pickupLocation={c.pickupLocation}
        deliveryEnabled={c.deliveryEnabled}
        deliveryOptions={c.deliveryOptions}
        coinsBalance={c.coinsBalance}
        maxRedeemPct={c.settings.rewards_max_redeem_pct}
        mealPass={c.mealPass}
        offers={c.offers}
        initial={{ fulfilment, locationId, quote: initialQuote, quoteError }}
        demoMode={c.settings.demo_mode}
      />
    </div>
  );
}
