import type { Metadata } from "next";
import { ClipboardList, IndianRupee, Percent, Repeat, Timer, CheckCircle2, Database, Info } from "lucide-react";
import { requireOutlet } from "@/server/merchant-context";
import { cancellationReasons, ordersByHour, rangeDays, revenueByCategory, salesByDay, summary, topItems } from "@/server/services/analytics";
import { Stat } from "@/components/ui/stat";
import { AreaSeries, BarSeries, RankBars } from "@/components/charts/charts";
import { RangeFilter, parseDays } from "@/components/shared/range-filter";
import { foodCategoryLabel } from "@/lib/constants";
import { inr, pct } from "@/lib/money";

export const metadata: Metadata = { title: "Analytics" };

export default async function MerchantAnalytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [sp, m] = await Promise.all([searchParams, requireOutlet()]);
  const days = parseDays(sp.days);
  const scope = { ...rangeDays(days), outletId: m.outlet.id };
  const [s, byDay, byHour, top, cats, cancels] = await Promise.all([
    summary(m.db, scope),
    salesByDay(m.db, scope),
    ordersByHour(m.db, scope),
    topItems(m.db, scope, 8),
    revenueByCategory(m.db, scope),
    cancellationReasons(m.db, scope),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">Analytics</h1>
          <p className="text-sm text-ink-500">{m.outlet.name} · computed from orders in the database</p>
        </div>
        <RangeFilter days={days} basePath="/merchant/analytics" exportHref={`/api/export/orders?days=${days}&outlet=${m.outlet.id}`} />
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Orders" value={s.orders - s.cancelled} icon={<ClipboardList />} tone="brand" hint={`${s.pickup} pickup · ${s.delivery} delivery`} />
        <Stat label="Food sales" value={inr(s.foodSales)} icon={<IndianRupee />} tone="success" hint="After discounts" />
        <Stat label="Your share (est.)" value={inr(s.merchantRevenue)} hint={`After ${inr(s.commission)} commission`} />
        <Stat label="Avg order" value={inr(s.aov)} hint="Student total incl. fees" />
        <Stat label="Avg prep" value={s.avgPrepMinutes != null ? `${s.avgPrepMinutes} min` : "—"} icon={<Timer />} hint={s.onTimeRate != null ? `${pct(s.onTimeRate, 0)} ready on time` : undefined} />
        <Stat label="Repeat students" value={pct(s.repeatRate, 0)} icon={<Repeat />} hint={`${s.students} students ordered`} />
      </section>

      <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
        <h2 className="font-display text-lg font-semibold">Food sales by day</h2>
        <AreaSeries className="mt-3" data={byDay} x="label" y="foodSales" xLabel="Day" yLabel="Food sales" format="inr" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">When students order</h2>
          <p className="text-xs text-ink-500">Orders placed per hour of day, across the selected range.</p>
          <BarSeries className="mt-3" data={byHour} x="label" y="orders" xLabel="Hour" yLabel="Orders" />
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Best sellers</h2>
          <RankBars className="mt-4" rows={top.map((t) => ({ label: t.name, value: t.qty, display: `${t.qty} · ${inr(t.revenue)}` }))} />
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Sales by food category</h2>
          <RankBars className="mt-4" format="inr" rows={cats.map((c) => ({ label: foodCategoryLabel(c.category), value: c.revenue, sub: `${c.qty} items` }))} />
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Percent className="size-4 text-ink-400" /> Cancellations · {pct(s.cancellationRate, 1)}</h2>
          {cancels.length ? (
            <ul className="mt-3 divide-y divide-sand text-sm">
              {cancels.map((c, i) => (
                <li key={i} className="flex justify-between gap-3 py-2">
                  <span className="text-ink-700">{c.reason} <span className="text-xs text-ink-400">· by {c.by.replace("_", " ")}</span></span>
                  <span className="font-semibold tabular">{c.n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 flex items-center gap-2 text-sm text-ink-500"><CheckCircle2 className="size-4 text-leaf-600" /> No cancellations in this period.</p>
          )}
        </section>
      </div>

      <div className="space-y-1 text-xs text-ink-400">
        {s.seeded ? <p className="flex items-center gap-1.5"><Database className="size-3.5" /> {s.seeded} of {s.orders} orders in this range ({pct(s.seededShare, 0)}) are seeded demo history.</p> : null}
        <p className="flex items-center gap-1.5"><Info className="size-3.5" /> “Your share” is an estimate: food sales minus commission at your agreed rate. Payments in this prototype are simulated, so no payouts happen.</p>
      </div>
    </div>
  );
}
