import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReceiptText, Star, ChevronRight } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { studentOrders } from "@/server/services/orders";
import { Suspense } from "react";
import { swiggyStatus } from "@/server/integrations/swiggy";
import { SwiggyActiveOrders } from "@/components/swiggy/swiggy-sections";
import { PoweredBySwiggy } from "@/components/swiggy/swiggy-ui";
import { ActiveOrderCard } from "@/components/student/active-order-card";
import { OrderStatusPill } from "@/components/shared/status-pill";
import { FoodImage } from "@/components/shared/food-image";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { ACTIVE_STATUSES } from "@/lib/order-state";
import { fmtDateTime } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Your orders" };

export default async function OrdersPage() {
  const ctx = await studentContext();
  if (!ctx.student) redirect("/login?next=/orders");
  const [orders, swiggy] = await Promise.all([studentOrders(ctx.db, ctx.student.id, 60), swiggyStatus(ctx.student.id)]);
  const swiggyOrders = swiggy.connected ? (
    <Suspense fallback={null}>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">Swiggy orders</h2>
          <PoweredBySwiggy />
        </div>
        <SwiggyActiveOrders userId={ctx.student.id} back="/orders" />
      </section>
    </Suspense>
  ) : null;
  const active = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const past = orders.filter((o) => !ACTIVE_STATUSES.includes(o.status));

  if (!orders.length) {
    return (
      <div className="mx-auto max-w-xl pt-6">
        <EmptyState
          icon={<ReceiptText />}
          title="No orders yet"
          body="Book a pickup slot at any campus outlet. Your live orders and receipts will show up here."
          action={<Link href="/explore" className={buttonClass("primary")}>Find something to eat</Link>}
        />
        {swiggyOrders ? <div className="mt-8">{swiggyOrders}</div> : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <h1 className="font-display text-2xl font-semibold sm:text-3xl">Your orders</h1>
      {active.length ? (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">Live now</h2>
          {active.map((o) => (
            <ActiveOrderCard key={o.id} order={o} />
          ))}
        </section>
      ) : null}

      {swiggyOrders}

      {past.length ? (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-500">Past orders</h2>
          <ul className="divide-y divide-sand overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card">
            {past.map((o) => (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="flex gap-3 p-4 transition hover:bg-cream active:bg-sand/60">
                  <FoodImage src={o.bannerUrl} alt="" className="size-14 shrink-0 rounded-xl" sizes="56px" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <span className="truncate font-semibold text-ink-900">{o.outletName}</span>
                      <span className="shrink-0 font-semibold tabular text-ink-900">{inr(o.total)}</span>
                    </div>
                    <p className="truncate text-sm text-ink-600">{o.items}</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <OrderStatusPill status={o.status} fulfilment={o.fulfilment} />
                      <span className="min-w-0 truncate text-xs text-ink-400">
                        {fmtDateTime(o.placedAt)} · {o.fulfilment === "pickup" ? "Pickup" : "Delivery"}
                      </span>
                      <span className="ml-auto shrink-0 text-xs">
                        {o.rating ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-leaf-700" aria-label={`You rated ${o.rating} out of 5`}>
                            <Star className="size-3 fill-current" aria-hidden /> {o.rating}
                          </span>
                        ) : o.status === "completed" ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-brand-600">
                            <Star className="size-3" aria-hidden /> Rate
                          </span>
                        ) : (
                          <ChevronRight className="size-4 text-ink-300" aria-hidden />
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-ink-300">{o.orderNumber}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
