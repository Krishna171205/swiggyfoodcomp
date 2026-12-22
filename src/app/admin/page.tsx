import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, Bike, CheckCircle2, ClipboardList, Database, HandCoins, IndianRupee, Info, LifeBuoy, Percent, Receipt, Repeat, Store, Timer, Users,
} from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { ordersByHour, outletPerformance, rangeDays, salesByDay, summary } from "@/server/services/analytics";
import { PageHeader } from "@/components/ui/card";
import { Stat } from "@/components/ui/stat";
import { AreaSeries, BarSeries, RankBars } from "@/components/charts/charts";
import { RangeFilter, parseDays } from "@/components/shared/range-filter";
import { inr, pct } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverview({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [sp, { db, counters: c, actor }] = await Promise.all([searchParams, adminRequest()]);
  const days = parseDays(sp.days ?? "1");
  const scope = rangeDays(days);
  const [s, byDay, byHour, outlets] = await Promise.all([summary(db, scope), salesByDay(db, scope), days === 1 ? ordersByHour(db, scope) : Promise.resolve([]), outletPerformance(db, scope)]);
  const rangeLabel = days === 1 ? "today" : `last ${days} days`;

  const attention = [
    { href: "/admin/merchants?status=pending", label: "Outlet applications", n: c.pending_merchants, icon: Store, hint: "waiting for review" },
    { href: "/admin/deliveries", label: "Unassigned deliveries", n: c.unassigned_deliveries, icon: Bike, hint: "need a partner" },
    { href: "/admin/orders?status=issues", label: "Late orders", n: c.late_orders, icon: Timer, hint: "past their slot" },
    { href: "/admin/orders?tab=refunds", label: "Refund requests", n: c.open_refunds, icon: HandCoins, hint: "to decide" },
    { href: "/admin/orders?tab=support", label: "Support tickets", n: c.open_tickets, icon: LifeBuoy, hint: "open" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Campus operations"
        title={`Hello, ${actor.fullName.split(" ")[0]}`}
        subtitle={`${c.open_outlets} of ${c.active_outlets} outlets open now · ${c.active_orders} active orders · ${c.partners_online} delivery partners online · ${c.students} students`}
        actions={<RangeFilter days={days} basePath="/admin" />}
      />

      <section aria-label="Needs attention" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {attention.map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className={cn(
              "group rounded-[var(--radius-card)] border p-4 shadow-card transition hover:shadow-lift",
              a.n ? "border-brand-200 bg-brand-50" : "border-sand-dark/60 bg-white",
            )}
          >
            <div className="flex items-center justify-between">
              <a.icon className={cn("size-5", a.n ? "text-brand-600" : "text-ink-400")} />
              <ArrowRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-600" />
            </div>
            <p className="mt-3 font-display text-2xl font-semibold tabular">{a.n}</p>
            <p className="text-sm font-semibold text-ink-800">{a.label}</p>
            <p className="text-xs text-ink-500">{a.n ? a.hint : "all clear"}</p>
          </Link>
        ))}
      </section>

      <section aria-labelledby="money" className="space-y-3">
        <h2 id="money" className="font-display text-lg font-semibold">Money · {rangeLabel}</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <Stat label="GMV" value={inr(s.gmv)} icon={<IndianRupee />} tone="brand" hint="Everything students paid on non-cancelled orders: food, fees and tax" />
          <Stat label="Platform revenue (est.)" value={inr(s.platformRevenue)} icon={<Receipt />} tone="success" hint={`${inr(s.commission)} commission + ${inr(s.serviceFees)} service fees + ${inr(Math.max(0, s.deliveryFees - s.partnerPay))} delivery margin`} />
          <Stat label="Merchant revenue (est.)" value={inr(s.merchantRevenue)} hint={`${inr(s.foodSales)} food sales minus commission`} />
          <Stat label="Discounts funded" value={inr(s.discounts)} icon={<Percent />} hint="Promo codes and Meal Pass" />
        </div>
        <p className="flex items-start gap-1.5 text-xs text-ink-500">
          <Info className="mt-0.5 size-3.5 shrink-0" /> GMV is not revenue. Platform and merchant revenue are estimates from each merchant&apos;s commission rate. All payments in this prototype are simulated, so no money actually moves.
        </p>
      </section>

      <section aria-labelledby="ops" className="space-y-3">
        <h2 id="ops" className="font-display text-lg font-semibold">Operations · {rangeLabel}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label="Orders" value={s.orders - s.cancelled} icon={<ClipboardList />} hint={`${s.pickup} pickup · ${s.delivery} delivery`} />
          <Stat label="Avg order" value={inr(s.aov)} hint="Student total" />
          <Stat label="Cancelled" value={pct(s.cancellationRate, 1)} icon={<AlertTriangle />} tone={s.cancellationRate > 8 ? "warning" : "neutral"} hint={`${s.cancelled} orders`} />
          <Stat label="Ready on time" value={s.onTimeRate != null ? pct(s.onTimeRate, 0) : "—"} icon={<Timer />} hint={s.avgPrepMinutes != null ? `Avg prep ${s.avgPrepMinutes} min` : "No timed orders"} />
          <Stat label="Delivery success" value={s.deliverySuccessRate != null ? pct(s.deliverySuccessRate, 0) : "—"} icon={<CheckCircle2 />} hint={`${pct(s.pickupShare, 0)} of orders were pickup`} />
          <Stat label="Students" value={s.students} icon={<Users />} hint={<span className="inline-flex items-center gap-1"><Repeat className="size-3" /> {pct(s.repeatRate, 0)} ordered again</span>} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          {days === 1 ? (
            <>
              <h2 className="font-display text-lg font-semibold">Orders by hour today</h2>
              <p className="text-xs text-ink-500">Pick 7, 30 or 90 days for the GMV trend.</p>
              <BarSeries className="mt-3" data={byHour} x="label" y="orders" xLabel="Hour" yLabel="Orders" />
            </>
          ) : (
            <>
              <h2 className="font-display text-lg font-semibold">GMV by day</h2>
              <AreaSeries className="mt-3" data={byDay} x="label" y="gmv" xLabel="Day" yLabel="GMV" format="inr" />
            </>
          )}
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Top outlets by GMV</h2>
            <Link href={`/admin/analytics?days=${days}`} className="text-sm font-semibold text-brand-600">Details →</Link>
          </div>
          <RankBars className="mt-4" format="inr" rows={outlets.slice(0, 6).map((o) => ({ label: o.name, sub: `${o.orders} orders`, value: o.gmv }))} />
        </section>
      </div>

      {s.seeded ? (
        <p className="flex items-center gap-1.5 text-xs text-ink-400">
          <Database className="size-3.5" /> {s.seeded} of {s.orders} orders in this range ({pct(s.seededShare, 0)}) are seeded demo history. The rest were placed in this prototype.
        </p>
      ) : null}
    </div>
  );
}
