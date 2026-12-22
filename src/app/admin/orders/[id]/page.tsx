import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bike, Store, User } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { loadOrderDetail } from "@/server/services/orders";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { OrderStatusPill, DeliveryStatusPill } from "@/components/shared/status-pill";
import { VegMark } from "@/components/shared/veg-mark";
import { AdminOrderActions, IssueRefundButton } from "@/components/admin/order-admin";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, type DeliveryStatus, type PaymentMethod } from "@/lib/constants";
import { statusLabel } from "@/lib/order-state";
import { fmtDateTime, fmtTime } from "@/lib/time";
import { inr, round2 } from "@/lib/money";
import { NotFoundPanel } from "@/components/shared/not-found-panel";

export const metadata: Metadata = { title: "Order" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { db }] = await Promise.all([params, adminRequest()]);
  if (!UUID.test(id)) return <NotFoundPanel title="Order not found" body="No order matches this link." href="/admin/orders" cta="All orders" />;
  const o = await loadOrderDetail(db, id);
  if (!o) return <NotFoundPanel title="Order not found" body="No order matches this link." href="/admin/orders" cta="All orders" />;
  const refunded = round2(o.refunds.filter((r) => r.status === "processed").reduce((s, r) => s + r.amount, 0));
  const refundable = round2(o.total - refunded);
  const canRefund = (o.paymentStatus === "paid" || o.paymentStatus === "refund_requested") && refundable > 0;

  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" /> All orders</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl">{o.orderNumber}</h1>
            <OrderStatusPill status={o.status} fulfilment={o.fulfilment} />
            <Badge>{o.fulfilment === "pickup" ? "Pickup" : "Delivery"}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-500">
            Placed {fmtDateTime(o.placedAt)} · {o.isAsap ? "ASAP" : "Scheduled"} for {fmtTime(o.scheduledFor)}
            {o.cancelReason ? ` · Cancelled by ${o.cancelledByRole ?? "system"}: ${o.cancelReason}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canRefund ? <IssueRefundButton orderId={o.id} orderNumber={o.orderNumber} max={refundable} /> : null}
          {o.fulfilment === "delivery" && o.status !== "completed" && o.status !== "cancelled" ? (
            <Link href="/admin/deliveries" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sand-dark bg-white px-3 text-sm font-semibold hover:bg-sand"><Bike className="size-4" /> Dispatch board</Link>
          ) : null}
        </div>
      </div>
      <Card className="p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Admin actions</p>
        {o.status === "completed" || o.status === "cancelled" ? (
          <p className="text-sm text-ink-600">This order is {o.status}. No further status changes are possible{canRefund ? ", but you can still issue a refund" : ""}.</p>
        ) : <AdminOrderActions orderId={o.id} status={o.status} fulfilment={o.fulfilment} />}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-display text-lg font-semibold">Items</h2>
            <ul className="mt-3 divide-y divide-sand">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <div className="flex gap-2">
                    <VegMark veg={i.isVeg} className="mt-1" />
                    <div>
                      <p className="font-medium">{i.quantity} × {i.name}{i.variant ? ` (${i.variant})` : ""}</p>
                      {i.addons.length ? <p className="text-xs text-ink-500">+ {i.addons.map((a) => a.name).join(", ")}</p> : null}
                      {i.instructions ? <p className="text-xs italic text-ink-500">“{i.instructions}”</p> : null}
                    </div>
                  </div>
                  <span className="tabular">{inr(i.lineTotal)}</span>
                </li>
              ))}
            </ul>
            {o.specialInstructions ? <p className="mt-2 rounded-xl bg-sand/60 px-3 py-2 text-sm">Note: {o.specialInstructions}</p> : null}
            <dl className="mt-4 space-y-1 border-t border-sand pt-3 text-sm">
              <Row label="Item total" value={inr(o.subtotal)} />
              {o.discount ? <Row label={`Promo${o.promoCode ? ` (${o.promoCode})` : ""}`} value={`−${inr(o.discount)}`} /> : null}
              {o.mealPassDiscount ? <Row label="Meal Pass" value={`−${inr(o.mealPassDiscount)}`} /> : null}
              {o.coinsRedeemed ? <Row label="Coins" value={`−${inr(o.coinsRedeemed)}`} /> : null}
              {o.packagingFee ? <Row label="Packaging" value={inr(o.packagingFee)} /> : null}
              <Row label="Service fee" value={inr(o.serviceFee)} />
              {o.deliveryFee ? <Row label="Delivery fee" value={inr(o.deliveryFee)} /> : null}
              <Row label="GST" value={inr(o.tax)} />
              <Row label="Total" value={inr(o.total)} strong />
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="font-display text-lg font-semibold">Activity</h2>
            <ol className="mt-3 space-y-2 text-sm">
              {o.history.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-20 shrink-0 text-xs tabular text-ink-500">{fmtTime(h.at)}</span>
                  <span>
                    <span className="font-medium">{statusLabel(h.to as never, o.fulfilment)}</span>
                    <span className="text-ink-500"> · {h.actorName ?? h.role ?? "system"}{h.role ? ` (${h.role.replace("_", " ")})` : ""}</span>
                    {h.note ? <span className="block text-xs text-ink-500">{h.note}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="space-y-3 p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><User className="size-4 text-ink-400" /> {o.student.name}</p>
            <p className="text-ink-600">{o.student.email}{o.student.phone ? ` · ${o.student.phone}` : ""}</p>
            <p className="flex items-center gap-2 border-t border-sand pt-3 font-semibold"><Store className="size-4 text-ink-400" /> {o.outlet.name}</p>
            <p className="text-ink-600">Counter: {o.outlet.locationName ?? "—"}</p>
            {o.deliveryLocation ? <p className="text-ink-600">Deliver to: {o.deliveryLocation.name}{o.deliveryLocation.zoneName ? ` (${o.deliveryLocation.zoneName})` : ""}{o.deliveryNote ? ` · “${o.deliveryNote}”` : ""}</p> : null}
          </Card>
          {o.assignment ? (
            <Card className="p-5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">Delivery</h2>
                <DeliveryStatusPill status={o.assignment.status as DeliveryStatus} />
              </div>
              <p className="mt-2">{o.assignment.partnerName} · {o.assignment.vehicle}</p>
              <p className="text-ink-500">{o.assignment.distanceM} m · partner earns {inr(o.assignment.earnings)} (demo)</p>
              <ol className="mt-3 space-y-1 text-xs text-ink-600">
                {o.assignment.history.map((h, i) => <li key={i}>{fmtTime(h.at)} · {h.to.replaceAll("_", " ")}{h.note ? ` — ${h.note}` : ""}</li>)}
              </ol>
            </Card>
          ) : null}
          <Card className="p-5 text-sm">
            <h2 className="font-display text-lg font-semibold">Payment</h2>
            <p className="mt-1">{PAYMENT_METHOD_LABEL[o.paymentMethod as PaymentMethod] ?? o.paymentMethod} · {PAYMENT_STATUS_LABEL[o.paymentStatus] ?? o.paymentStatus}</p>
            <ul className="mt-2 space-y-1 text-xs text-ink-500">
              {o.payments.map((p, i) => <li key={i}>{fmtDateTime(p.createdAt)} · {inr(p.amount)} · {p.status} · ref {p.reference} ({p.provider})</li>)}
            </ul>
            <p className="mt-2 text-xs text-ink-400">Simulated payment records — no gateway is connected.</p>
            {o.refunds.length ? (
              <div className="mt-3 border-t border-sand pt-3">
                <p className="font-semibold">Refunds</p>
                <ul className="mt-1 space-y-1 text-xs text-ink-600">
                  {o.refunds.map((r) => <li key={r.id}>{fmtDateTime(r.createdAt)} · {inr(r.amount)} · {r.status} · {r.reason}</li>)}
                </ul>
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={strong ? "flex justify-between border-t border-sand pt-2 font-semibold" : "flex justify-between text-ink-600"}><dt>{label}</dt><dd className="tabular">{value}</dd></div>;
}
