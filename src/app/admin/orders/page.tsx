import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Download, HandCoins, LifeBuoy, Search } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { adminOrders, adminOutlets, listRefunds, supportTickets } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { LinkTabs } from "@/components/ui/link-tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { OrderStatusPill, DeliveryStatusPill } from "@/components/shared/status-pill";
import { RefundDecision, ResolveTicketButton } from "@/components/admin/order-admin";
import { ORDER_STATUSES, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, type DeliveryStatus, type OrderStatus, type PaymentMethod } from "@/lib/constants";
import { fmtDateTime, relativeMinutes } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Orders & refunds" };

type SP = { tab?: string; q?: string; status?: string; outlet?: string; fulfilment?: string; days?: string; refunds?: string };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, { db, counters }] = await Promise.all([searchParams, adminRequest()]);
  const tab = sp.tab === "refunds" || sp.tab === "support" ? sp.tab : "orders";
  return (
    <div>
      <PageHeader title="Orders & refunds" subtitle="Oversee every order on the platform. Admin changes go through the same state rules as merchants and partners, and are audited." />
      <LinkTabs
        active={tab}
        tabs={[
          { key: "orders", label: "Orders", href: "/admin/orders" },
          { key: "refunds", label: "Refunds", href: "/admin/orders?tab=refunds", count: counters.open_refunds || undefined },
          { key: "support", label: "Support", href: "/admin/orders?tab=support", count: counters.open_tickets || undefined },
        ]}
      />
      <div className="mt-4">
        {tab === "orders" ? <OrdersTab sp={sp} db={db} /> : tab === "refunds" ? <RefundsTab sp={sp} db={db} /> : <SupportTab db={db} />}
      </div>
    </div>
  );
}

type Db = Awaited<ReturnType<typeof adminRequest>>["db"];

async function OrdersTab({ sp, db }: { sp: SP; db: Db }) {
  const status = sp.status === "active" || sp.status === "issues" || (ORDER_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as OrderStatus | "active" | "issues") : null;
  const fulfilment = sp.fulfilment === "pickup" || sp.fulfilment === "delivery" ? sp.fulfilment : null;
  const days = [1, 7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 7;
  const [orders, outlets] = await Promise.all([
    adminOrders(db, { text: sp.q, status, outletId: sp.outlet || null, fulfilment, days, limit: 200 }),
    adminOutlets(db),
  ]);
  return (
    <>
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input type="hidden" name="tab" value="orders" />
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <Input name="q" defaultValue={sp.q ?? ""} placeholder="Order number, student name or email" className="pl-9" aria-label="Search orders" />
        </div>
        <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="w-40">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="issues">Needs attention</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
        </Select>
        <Select name="outlet" defaultValue={sp.outlet ?? ""} aria-label="Outlet" className="w-44">
          <option value="">All outlets</option>
          {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Select name="fulfilment" defaultValue={fulfilment ?? ""} aria-label="Fulfilment" className="w-36">
          <option value="">Pickup + delivery</option>
          <option value="pickup">Pickup</option>
          <option value="delivery">Delivery</option>
        </Select>
        <Select name="days" defaultValue={String(days)} aria-label="Period" className="w-32">
          <option value="1">Today</option>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
        </Select>
        <Button type="submit" variant="dark">Filter</Button>
        <a href={`/api/export/orders?days=${days}`} className={buttonClass("outline", "md")} download><Download className="size-4" /> CSV</a>
      </form>
      {orders.length ? (
        <TableWrap>
          <Table className="min-w-[960px]">
            <thead><tr><Th>Order</Th><Th>Student</Th><Th>Outlet</Th><Th>Status</Th><Th>Payment</Th><Th className="text-right">Total</Th><Th>Placed</Th><Th /></tr></thead>
            <tbody>
              {orders.map((o) => (
                <Tr key={o.id}>
                  <Td>
                    <Link href={`/admin/orders/${o.id}`} className="font-semibold text-ink-900 hover:text-brand-600">{o.order_number}</Link>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      <Badge>{o.fulfilment === "pickup" ? "Pickup" : "Delivery"}</Badge>
                      {o.late ? <Badge tone="danger">Late</Badge> : null}
                      {o.open_refund ? <Badge tone="warning">Refund asked</Badge> : null}
                      {o.is_seed ? <Badge tone="neutral">Seeded</Badge> : null}
                    </div>
                  </Td>
                  <Td><p className="text-sm">{o.student}</p><p className="text-xs text-ink-500">{o.student_email}</p></Td>
                  <Td className="text-sm">{o.outlet}</Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <OrderStatusPill status={o.status} fulfilment={o.fulfilment} />
                      {o.delivery_status ? <DeliveryStatusPill status={o.delivery_status as DeliveryStatus} /> : null}
                      {o.cancel_reason ? <span className="max-w-44 truncate text-[11px] text-ink-500" title={o.cancel_reason}>{o.cancel_reason}</span> : null}
                    </div>
                  </Td>
                  <Td className="text-xs"><p>{PAYMENT_METHOD_LABEL[o.payment_method as PaymentMethod] ?? o.payment_method}</p><p className="text-ink-500">{PAYMENT_STATUS_LABEL[o.payment_status] ?? o.payment_status}</p></Td>
                  <Td className="text-right font-semibold tabular">{inr(o.total)}</Td>
                  <Td className="text-xs text-ink-500" title={fmtDateTime(o.placed_at)}>{relativeMinutes(o.placed_at)}</Td>
                  <Td className="text-right"><Link href={`/admin/orders/${o.id}`} className="text-sm font-semibold text-brand-600">Open</Link></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : <EmptyState icon={<ClipboardList />} title="No orders match" body="Try a wider period or clear the filters." />}
      <p className="mt-3 text-xs text-ink-400">Showing the latest {orders.length} matching orders (max 200).</p>
    </>
  );
}

async function RefundsTab({ sp, db }: { sp: SP; db: Db }) {
  const status = sp.refunds === "all" ? null : sp.refunds === "processed" || sp.refunds === "rejected" ? sp.refunds : "requested";
  const refunds = await listRefunds(db, status);
  const filters = [["requested", "To decide"], ["processed", "Processed"], ["rejected", "Declined"], ["all", "All"]] as const;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {filters.map(([k, label]) => (
          <Link key={k} href={`/admin/orders?tab=refunds&refunds=${k}`} className={(status ?? "all") === k ? "rounded-full bg-ink-900 px-3 py-1.5 text-sm font-semibold text-white" : "rounded-full border border-sand-dark bg-white px-3 py-1.5 text-sm font-semibold text-ink-700"}>{label}</Link>
        ))}
        <p className="ml-auto text-xs text-ink-500">All refunds are simulated. No payment gateway is connected.</p>
      </div>
      {refunds.length ? (
        <TableWrap>
          <Table className="min-w-[860px]">
            <thead><tr><Th>Order</Th><Th>Reason</Th><Th className="text-right">Amount</Th><Th>Status</Th><Th>Requested</Th><Th className="text-right">Decision</Th></tr></thead>
            <tbody>
              {refunds.map((r) => (
                <Tr key={r.id}>
                  <Td><Link href={`/admin/orders/${r.order_id}`} className="font-semibold hover:text-brand-600">{r.order_number}</Link><p className="text-xs text-ink-500">{r.student} · {r.outlet}</p></Td>
                  <Td className="max-w-64 text-sm">{r.reason}{r.note ? <p className="text-xs text-ink-500">Note: {r.note}</p> : null}</Td>
                  <Td className="text-right tabular"><span className="font-semibold">{inr(r.amount)}</span><p className="text-xs text-ink-500">of {inr(r.order_total)}</p></Td>
                  <Td><Badge tone={r.status === "requested" ? "warning" : r.status === "processed" ? "success" : "neutral"}>{r.status === "processed" ? "Refunded (sim.)" : r.status}</Badge></Td>
                  <Td className="text-xs text-ink-500">{fmtDateTime(r.created_at)}{r.requested_by_name ? <p>by {r.requested_by_name}</p> : null}</Td>
                  <Td>{r.status === "requested" ? <RefundDecision refundId={r.id} amount={r.amount} max={r.order_total} orderNumber={r.order_number} /> : <p className="text-right text-xs text-ink-500">{r.processed_by_name ? `${r.processed_by_name} · ` : ""}{r.processed_at ? fmtDateTime(r.processed_at) : ""}</p>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : <EmptyState icon={<HandCoins />} title={status === "requested" ? "No refund requests waiting" : "No refunds here"} body="Students request refunds from their order page." />}
    </>
  );
}

async function SupportTab({ db }: { db: Db }) {
  const tickets = await supportTickets(db);
  return tickets.length ? (
    <div className="space-y-3">
      {tickets.map((t) => (
        <article key={t.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{t.subject}</h3>
              <Badge tone={t.status === "resolved" ? "success" : "warning"}>{t.status}</Badge>
              {t.order_number ? <Link href={`/admin/orders/${t.order_id}`} className="text-xs font-semibold text-brand-600">{t.order_number}</Link> : null}
            </div>
            <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{t.message}</p>
            <p className="mt-1 text-xs text-ink-500">{t.user_name} · {fmtDateTime(t.created_at)}</p>
          </div>
          {t.status !== "resolved" ? <ResolveTicketButton ticketId={t.id} /> : null}
        </article>
      ))}
    </div>
  ) : <EmptyState icon={<LifeBuoy />} title="No support tickets" body="Students can raise one from any order or their profile." />;
}
