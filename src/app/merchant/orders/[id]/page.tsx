import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bike, Clock, Store } from "lucide-react";
import { merchantRequest } from "@/server/merchant-context";
import { loadOrderDetail } from "@/server/services/orders";
import { OrderActions } from "@/components/merchant/order-card";
import { OrderStatusPill, DeliveryStatusPill } from "@/components/shared/status-pill";
import { VegMark } from "@/components/shared/veg-mark";
import { OrderTracker } from "@/components/student/order-tracker";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, type DeliveryStatus, type PaymentMethod } from "@/lib/constants";
import { fmtDateTime, fmtTime, relativeMinutes } from "@/lib/time";
import { inr } from "@/lib/money";
import { NotFoundPanel } from "@/components/shared/not-found-panel";

export const metadata: Metadata = { title: "Order" };

export default async function MerchantOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await merchantRequest();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <NotFoundPanel title="Order not found" body="It doesn’t exist, or it belongs to another outlet." href="/merchant/orders" cta="Order board" />;
  const o = await loadOrderDetail(m.db, id);
  // Staff only see orders for outlets they manage (admins see all).
  if (!o || !m.outlets.some((x) => x.id === o.outlet.id)) return <NotFoundPanel title="Order not found" body="It doesn’t exist, or it belongs to another outlet." href="/merchant/orders" cta="Order board" />;
  const customer = `${o.student.name.split(" ")[0]} ${o.student.name.split(" ")[1]?.[0] ?? ""}.`.trim();
  const foodValue = o.subtotal - o.discount - o.mealPassDiscount;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link href="/merchant/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <ArrowLeft className="size-4" /> Order board
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold">{o.orderNumber}</h1>
            <OrderStatusPill status={o.status} fulfilment={o.fulfilment} />
          </div>
          <p className="mt-1 text-sm text-ink-600">
            {customer} · placed {fmtDateTime(o.placedAt)} · {o.outlet.name}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-lg bg-ink-900 px-2 py-1 font-semibold text-white">
              {o.fulfilment === "pickup" ? <Store className="size-3.5" /> : <Bike className="size-3.5" />}
              {o.fulfilment === "pickup" ? "Pickup" : `Delivery → ${o.deliveryLocation?.name ?? "campus"}`}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-sand px-2 py-1 font-semibold">
              <Clock className="size-3.5" /> Slot {fmtTime(o.scheduledFor)} ({relativeMinutes(o.scheduledFor)})
            </span>
          </div>
        </div>
        <OrderActions order={{ id: o.id, status: o.status, fulfilment: o.fulfilment, delivery: o.assignment ? { status: o.assignment.status, partnerName: o.assignment.partnerName } : null }} outletId={o.outlet.id} />
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <h2 className="font-display text-lg font-semibold">Items</h2>
            <ul className="mt-3 divide-y divide-sand">
              {o.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2.5 text-sm">
                  <span className="flex gap-2">
                    <VegMark veg={i.isVeg} className="mt-0.5" />
                    <span>
                      <b>{i.quantity}×</b> {i.name}{i.variant ? <span className="text-ink-500"> · {i.variant}</span> : null}
                      {i.addons.length ? <span className="block text-xs text-ink-500">+ {i.addons.map((a) => a.name).join(", ")}</span> : null}
                      {i.instructions ? <span className="block text-xs font-medium text-amber-800">“{i.instructions}”</span> : null}
                    </span>
                  </span>
                  <span className="tabular">{inr(i.lineTotal)}</span>
                </li>
              ))}
            </ul>
            {o.specialInstructions ? <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">Kitchen note: {o.specialInstructions}</p> : null}
            <dl className="mt-3 space-y-1 border-t border-sand pt-3 text-sm">
              <Row k="Item total" v={inr(o.subtotal)} />
              {o.discount > 0 ? <Row k={`Promo${o.promoCode ? ` (${o.promoCode})` : ""}`} v={`−${inr(o.discount)}`} /> : null}
              {o.mealPassDiscount > 0 ? <Row k="Meal Pass" v={`−${inr(o.mealPassDiscount)}`} /> : null}
              <Row k={<b>Food value to outlet (before commission)</b>} v={<b>{inr(foodValue)}</b>} />
              <Row k="Student paid in total" v={inr(o.total)} />
              <Row k="Payment" v={`${PAYMENT_METHOD_LABEL[o.paymentMethod as PaymentMethod] ?? o.paymentMethod} · ${PAYMENT_STATUS_LABEL[o.paymentStatus] ?? o.paymentStatus}`} />
            </dl>
          </section>

          {o.assignment ? (
            <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Delivery</h2>
                <DeliveryStatusPill status={o.assignment.status as DeliveryStatus} />
              </div>
              <p className="mt-2 text-sm text-ink-700">{o.assignment.partnerName} · {o.assignment.vehicle}</p>
              <p className="text-xs text-ink-500">At the counter, ask the partner for the handoff code on their app and verify it before handing over.</p>
            </section>
          ) : null}
        </div>

        <aside className="space-y-5">
          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <h2 className="mb-4 font-display text-base font-semibold">Progress</h2>
            <OrderTracker
              status={o.status}
              fulfilment={o.fulfilment}
              times={{ placed: o.placedAt, accepted: o.acceptedAt, preparing: o.preparingAt, ready: o.readyAt, out_for_delivery: o.outForDeliveryAt, completed: o.completedAt }}
              cancelled={o.status === "cancelled" ? { at: o.cancelledAt, reason: o.cancelReason } : undefined}
            />
          </section>
          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 text-xs shadow-card">
            <h2 className="mb-3 text-sm font-semibold">Activity</h2>
            <ul className="space-y-2">
              {o.history.map((h, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-16 shrink-0 tabular text-ink-400">{fmtTime(h.at)}</span>
                  <span>
                    <b>{h.to}</b>{h.actorName ? ` · ${h.actorName}` : h.role ? ` · ${h.role}` : ""}
                    {h.note ? <span className="block text-ink-500">{h.note}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-600">{k}</dt>
      <dd className="tabular text-right">{v}</dd>
    </div>
  );
}
