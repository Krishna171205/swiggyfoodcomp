import type { Metadata } from "next";
import Link from "next/link";
import { ChefHat, ClipboardList, IndianRupee, Timer, TriangleAlert, CheckCircle2, Layers, ArrowRight, Database } from "lucide-react";
import { requireOutlet } from "@/server/merchant-context";
import { prepQueue } from "@/server/services/merchant";
import { ordersByHour, rangeDays, summary, todayScope, topItems } from "@/server/services/analytics";
import { Stat } from "@/components/ui/stat";
import { Badge, type Tone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { BarSeries, RankBars } from "@/components/charts/charts";
import { BatchCard } from "@/components/merchant/batch-card";
import { OrderActions } from "@/components/merchant/order-card";
import { OrderStatusPill } from "@/components/shared/status-pill";
import { RISK_LABEL } from "@/lib/kitchen";
import { fmtTime, greeting } from "@/lib/time";
import { inr, pct } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Overview" };

const RISK_TONE: Record<string, Tone> = { scheduled: "neutral", start_now: "warning", at_risk: "danger", late: "danger", waiting_pickup: "success" };

export default async function MerchantOverview() {
  const m = await requireOutlet();
  const scope = { ...todayScope(), outletId: m.outlet.id };
  const week = { ...rangeDays(7), outletId: m.outlet.id };
  const [today, queue, hours, top] = await Promise.all([summary(m.db, scope), prepQueue(m.db, m.outlet.id), ordersByHour(m.db, scope), topItems(m.db, week, 6)]);
  const live = queue.orders.filter((o) => o.status !== "ready");
  const waiting = queue.orders.filter((o) => o.status === "ready");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-brand-600">{greeting()}, {m.actor.fullName.split(" ")[0]}</p>
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">{m.outlet.name} today</h1>
        </div>
        <Link href="/merchant/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700">
          Open order board <ArrowRight className="size-4" />
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Orders" value={today.orders - today.cancelled} hint={`${today.active} in progress`} icon={<ClipboardList />} tone="brand" />
        <Stat label="Food sales" value={inr(today.foodSales)} hint={`≈ ${inr(today.merchantRevenue)} after commission (est.)`} icon={<IndianRupee />} tone="success" />
        <Stat label="Avg prep" value={today.avgPrepMinutes != null ? `${today.avgPrepMinutes} min` : "—"} hint="Start → ready, today" icon={<Timer />} />
        <Stat label="Ready on time" value={today.onTimeRate != null ? pct(today.onTimeRate, 0) : "—"} hint="Ready within 2 min of slot" icon={<CheckCircle2 />} />
        <Stat label="Cancelled" value={today.cancelled} hint={today.orders ? `${pct(today.cancellationRate, 0)} of orders` : "No orders yet"} icon={<TriangleAlert />} tone={today.cancelled ? "warning" : "neutral"} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><ChefHat className="size-5 text-brand-600" /> Smart prep queue</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone={queue.capacityLeft ? "success" : "danger"}>{queue.preparing}/{queue.maxConcurrent} cooking</Badge>
              {queue.awaitingAcceptance ? <Badge tone="warning" dot>{queue.awaitingAcceptance} to accept</Badge> : null}
              {queue.atRisk ? <Badge tone="danger">{queue.atRisk} at risk</Badge> : null}
            </div>
          </div>
          <p className="mt-1 text-xs text-ink-500">Sorted by when each order must start so it&apos;s ready for its slot (slot time minus the slowest item&apos;s prep time). Simple rules, no guesswork.</p>
          {live.length ? (
            <ul className="mt-4 divide-y divide-sand">
              {live.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div
                    className={cn(
                      "w-[4.75rem] shrink-0 rounded-xl px-1.5 py-1.5 text-center",
                      o.risk === "late" || o.risk === "at_risk" ? "bg-red-50 text-nonveg" : o.risk === "start_now" ? "bg-amber-50 text-amber-800" : "bg-sand/70 text-ink-900",
                    )}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">Start by</p>
                    <p className="whitespace-nowrap font-display text-sm font-semibold tabular">{fmtTime(o.prepStartBy)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link href={`/merchant/orders/${o.id}`} className="font-semibold hover:text-brand-700">{o.orderNumber}</Link>
                      <OrderStatusPill status={o.status} fulfilment={o.fulfilment} />
                      <Badge tone={RISK_TONE[o.risk]}>{RISK_LABEL[o.risk]}</Badge>
                    </p>
                    <p className="truncate text-xs text-ink-500">
                      {o.fulfilment === "pickup" ? "Pickup" : "Delivery"} {fmtTime(o.scheduledFor)} · {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </p>
                  </div>
                  <OrderActions order={o} outletId={m.outlet.id} compact />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="mt-4" title="Queue is clear" body="New orders show up here the moment students place them." />
          )}
          {waiting.length ? (
            <p className="mt-3 rounded-xl bg-leaf-50 px-3 py-2 text-xs text-leaf-700">
              {waiting.length} ready order{waiting.length > 1 ? "s" : ""} waiting at the counter: {waiting.map((o) => o.orderNumber).join(", ")}
            </p>
          ) : null}
        </section>

        <div className="space-y-6">
          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Layers className="size-5 text-brand-600" /> Batch Kitchen</h2>
            {queue.batchEnabled ? (
              <>
                <p className="mt-1 text-xs text-ink-500">Accepted orders with slots inside the same {queue.batchWindow}-minute window, grouped so shared dishes are cooked together.</p>
                <div className="mt-3 space-y-3">
                  {queue.batches.length ? (
                    queue.batches.map((b, i) => <BatchCard key={i} batch={b} outletId={m.outlet.id} />)
                  ) : (
                    <p className="rounded-xl bg-cream p-3 text-sm text-ink-500">No batch suggestions right now. They appear when two or more accepted orders share a slot window.</p>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-500">Batch Kitchen is off for this outlet. <Link href="/merchant/settings" className="font-semibold text-brand-600">Turn it on in settings</Link>.</p>
            )}
          </section>

          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <h2 className="font-display text-lg font-semibold">Top dishes · last 7 days</h2>
            <RankBars className="mt-4" rows={top.map((t) => ({ label: t.name, value: t.qty, display: `${t.qty} sold` }))} />
          </section>
        </div>
      </div>

      <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
        <h2 className="font-display text-lg font-semibold">Orders by hour · today</h2>
        <BarSeries className="mt-3" data={hours} x="label" y="orders" xLabel="Hour" yLabel="Orders" />
      </section>

      {today.seeded ? (
        <p className="flex items-center gap-1.5 text-xs text-ink-400"><Database className="size-3.5" /> {today.seeded} of today&apos;s orders are seeded demo data. Commission figures are estimates at your agreed rate.</p>
      ) : null}
    </div>
  );
}
