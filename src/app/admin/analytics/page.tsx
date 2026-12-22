import type { Metadata } from "next";
import { Database, Download, Info } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { cancellationReasons, offerRedemptions, ordersByHour, outletPerformance, rangeDays, revenueByCampus, revenueByCategory, salesByDay, summary, topItems } from "@/server/services/analytics";
import { PageHeader } from "@/components/ui/card";
import { Stat } from "@/components/ui/stat";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { AreaSeries, BarSeries, RankBars } from "@/components/charts/charts";
import { RangeFilter, parseDays } from "@/components/shared/range-filter";
import { foodCategoryLabel } from "@/lib/constants";
import { inr, pct } from "@/lib/money";

export const metadata: Metadata = { title: "Analytics" };

export default async function AdminAnalytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [sp, { db }] = await Promise.all([searchParams, adminRequest()]);
  const days = parseDays(sp.days ?? "30");
  const scope = rangeDays(days);
  const [s, byDay, byHour, top, cats, cancels, outlets, campuses, offers] = await Promise.all([
    summary(db, scope), salesByDay(db, scope), ordersByHour(db, scope), topItems(db, scope, 10), revenueByCategory(db, scope), cancellationReasons(db, scope),
    outletPerformance(db, scope), revenueByCampus(db, scope), offerRedemptions(db, scope),
  ]);
  const csv = (r: string) => `/api/export/${r}?days=${days}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" subtitle="Platform-wide reports computed from orders in the database." actions={<RangeFilter days={days} basePath="/admin/analytics" exportHref={csv("orders")} />} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="GMV" value={inr(s.gmv)} hint="Paid by students" />
        <Stat label="Platform rev. (est.)" value={inr(s.platformRevenue)} hint="Commission + fees + delivery margin" />
        <Stat label="Orders" value={s.orders - s.cancelled} hint={`${pct(s.cancellationRate, 1)} cancelled`} />
        <Stat label="Avg order" value={inr(s.aov)} />
        <Stat label="Pickup share" value={pct(s.pickupShare, 0)} hint={`${s.pickup} pickup · ${s.delivery} delivery`} />
        <Stat label="Repeat students" value={pct(s.repeatRate, 0)} hint={`${s.students} students`} />
      </section>

      <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
        <h2 className="font-display text-lg font-semibold">GMV by day</h2>
        <AreaSeries className="mt-3" data={byDay} x="label" y="gmv" xLabel="Day" yLabel="GMV" format="inr" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Orders by hour</h2>
          <p className="text-xs text-ink-500">When campus orders — useful for slot capacity planning.</p>
          <BarSeries className="mt-3" data={byHour} x="label" y="orders" xLabel="Hour" yLabel="Orders" />
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg font-semibold">Top dishes</h2><a href={csv("items")} download className="text-sm font-semibold text-brand-600">CSV</a></div>
          <RankBars className="mt-4" rows={top.map((t) => ({ label: t.name, sub: t.outlet, value: t.qty, display: `${t.qty} · ${inr(t.revenue)}` }))} />
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Food sales by category</h2>
          <RankBars className="mt-4" format="inr" rows={cats.map((c) => ({ label: foodCategoryLabel(c.category), sub: `${c.qty} items`, value: c.revenue }))} />
        </section>
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">Cancellation reasons</h2>
          {cancels.length ? (
            <ul className="mt-3 divide-y divide-sand text-sm">
              {cancels.map((c, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{c.reason} <span className="text-xs text-ink-400">· {c.by.replace("_", " ")}</span></span><span className="font-semibold tabular">{c.n}</span></li>)}
            </ul>
          ) : <p className="mt-3 text-sm text-ink-500">No cancellations in this period.</p>}
        </section>
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Outlet performance</h2>
          <a href={csv("outlets")} download className={buttonClass("outline", "sm")}><Download className="size-4" /> CSV</a>
        </div>
        <TableWrap>
          <Table className="min-w-[860px]">
            <thead><tr><Th>Outlet</Th><Th className="text-right">Orders</Th><Th className="text-right">GMV</Th><Th className="text-right">Food sales</Th><Th className="text-right">Commission (est.)</Th><Th className="text-right">Cancelled</Th><Th className="text-right">Avg prep</Th><Th className="text-right">Rating</Th></tr></thead>
            <tbody>
              {outlets.map((o) => (
                <Tr key={o.id}>
                  <Td><p className="font-semibold">{o.name}</p><p className="text-xs text-ink-500">{o.merchant} · {o.commission_rate}%{o.status !== "active" ? <> · <Badge>{o.status}</Badge></> : null}</p></Td>
                  <Td className="text-right tabular">{o.orders}</Td>
                  <Td className="text-right tabular">{inr(o.gmv)}</Td>
                  <Td className="text-right tabular">{inr(o.food_sales)}</Td>
                  <Td className="text-right tabular">{inr((o.food_sales * o.commission_rate) / 100)}</Td>
                  <Td className="text-right tabular">{o.cancelled}</Td>
                  <Td className="text-right tabular">{o.avg_prep != null ? `${Math.round(o.avg_prep)} min` : "—"}</Td>
                  <Td className="text-right tabular">{Number(o.rating).toFixed(1)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">Offer redemptions</h2>
            <a href={csv("promotions")} download className={buttonClass("outline", "sm")}><Download className="size-4" /> CSV</a>
          </div>
          <TableWrap>
            <Table className="min-w-[480px]">
              <thead><tr><Th>Code</Th><Th className="text-right">Uses</Th><Th className="text-right">Discount</Th><Th className="text-right">GMV on orders</Th></tr></thead>
              <tbody>
                {offers.map((o) => (
                  <Tr key={o.code}><Td><span className="font-mono font-semibold">{o.code}</span> {!o.is_active ? <Badge>Paused</Badge> : null}</Td><Td className="text-right tabular">{o.redemptions}</Td><Td className="text-right tabular">{inr(o.discount)}</Td><Td className="text-right tabular">{inr(o.gmv)}</Td></Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </section>
        <section>
          <h2 className="mb-3 font-display text-lg font-semibold">By campus</h2>
          <TableWrap>
            <Table className="min-w-[360px]">
              <thead><tr><Th>Campus</Th><Th className="text-right">Orders</Th><Th className="text-right">GMV</Th></tr></thead>
              <tbody>{campuses.map((c) => <Tr key={c.campus}><Td className="font-semibold">{c.campus}</Td><Td className="text-right tabular">{c.orders}</Td><Td className="text-right tabular">{inr(c.gmv)}</Td></Tr>)}</tbody>
            </Table>
          </TableWrap>
          <p className="mt-3 text-xs text-ink-500">Only DTU is configured in this prototype; add campuses under Campus &amp; zones.</p>
        </section>
      </div>

      <div className="space-y-1 text-xs text-ink-400">
        {s.seeded ? <p className="flex items-center gap-1.5"><Database className="size-3.5" /> {s.seeded} of {s.orders} orders in this range ({pct(s.seededShare, 0)}) are seeded demo history.</p> : null}
        <p className="flex items-center gap-1.5"><Info className="size-3.5" /> Revenue figures are estimates from commission rates; payments are simulated. CSV exports contain no student contact details.</p>
      </div>
    </div>
  );
}
