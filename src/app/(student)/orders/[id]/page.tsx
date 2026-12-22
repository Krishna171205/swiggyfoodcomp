import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, Bike, CheckCircle2, Clock, KeyRound, MapPin, PartyPopper, QrCode, ReceiptText, ShieldCheck, Store } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { studentOrder, type StudentOrderView } from "@/server/services/orders";
import { OrderTracker } from "@/components/student/order-tracker";
import { CancelOrder, RateOrder, RefundRequest, SupportButton } from "@/components/student/order-actions";
import { OrderStatusPill, DeliveryStatusPill } from "@/components/shared/status-pill";
import { RouteMap } from "@/components/shared/route-map";
import { VegMark } from "@/components/shared/veg-mark";
import { Badge } from "@/components/ui/badge";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, type DeliveryStatus, type PaymentMethod } from "@/lib/constants";
import { fmtDateTime, fmtTime, relativeMinutes } from "@/lib/time";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { NotFoundPanel } from "@/components/shared/not-found-panel";

export const metadata: Metadata = { title: "Order" };

function headline(o: StudentOrderView): { title: string; body: string; tone: "brand" | "leaf" | "ink" | "danger" | "warning" } {
  const slot = fmtTime(o.scheduledFor);
  const pickup = o.fulfilment === "pickup";
  switch (o.status) {
    case "placed":
      return o.stuckUnaccepted
        ? { title: `${o.outlet.name} hasn't accepted yet`, body: `Your ${slot} slot has arrived and the outlet still hasn't confirmed. You can keep waiting or cancel below for a full simulated refund.`, tone: "warning" }
        : { title: `Waiting for ${o.outlet.name} to accept`, body: `${pickup ? "Pickup" : "Kitchen dispatch"} slot ${slot}. Most outlets accept within a couple of minutes.`, tone: "brand" };
    case "accepted":
      return o.runningLate
        ? { title: "Accepted — running behind", body: `The kitchen hasn't started yet and your ${slot} slot has passed. Use “Get help” if you can't wait.`, tone: "warning" }
        : { title: "Accepted — your slot is locked in", body: `The kitchen will time your order for ${slot}.`, tone: "brand" };
    case "preparing":
      return o.runningLate
        ? { title: "Still being prepared", body: `It's taking longer than your ${slot} slot. It will show as ready here the moment it is.`, tone: "warning" }
        : { title: "Being prepared", body: pickup ? `Aiming for your ${slot} pickup slot.` : `It leaves the kitchen around ${slot}.`, tone: "brand" };
    case "ready":
      return pickup
        ? { title: "Ready! Head to the counter", body: `Show the QR below at ${o.outlet.name}${o.outlet.locationName ? `, ${o.outlet.locationName}` : ""}.`, tone: "leaf" }
        : { title: "Packed and waiting for pickup", body: o.assignment ? `${o.assignment.partnerName} is assigned to your order.` : "Finding a campus delivery partner.", tone: "brand" };
    case "out_for_delivery":
      return { title: "On the way to you", body: o.estimatedDeliveryAt ? `Expected around ${fmtTime(o.estimatedDeliveryAt)} (estimate).` : "Your partner is heading over.", tone: "brand" };
    case "completed":
      return { title: pickup ? "Collected. Enjoy!" : "Delivered. Enjoy!", body: o.completedAt ? `${pickup ? "Collected" : "Delivered"} at ${fmtTime(o.completedAt)}.` : "", tone: "ink" };
    case "cancelled":
      return { title: "Order cancelled", body: o.cancelReason ?? "", tone: "danger" };
  }
}

function deliveryProgress(status: string | undefined, sim: number): number {
  switch (status) {
    case "picked_up":
      return 6;
    case "en_route":
      return Math.max(10, sim);
    case "at_customer":
    case "delivered":
      return 100;
    default:
      return 0;
  }
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const [{ id }, sp, ctx] = await Promise.all([params, searchParams, studentContext()]);
  if (!ctx.student) redirect(`/login?next=/orders/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <NotFoundPanel title="Order not found" body="This order doesn’t exist, or it belongs to another account." href="/orders" cta="Your orders" />;
  const o = await studentOrder(ctx.db, ctx.student, id);
  if (!o) return <NotFoundPanel title="Order not found" body="This order doesn’t exist, or it belongs to another account." href="/orders" cta="Your orders" />;
  const h = headline(o);
  const live = !["completed", "cancelled"].includes(o.status);
  const showQr = o.fulfilment === "pickup" && o.qrSvg && live;
  const openRefund = o.refunds.some((r) => r.status === "requested" || r.status === "approved");

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900">
          <ArrowLeft className="size-4" /> All orders
        </Link>
        <span className="text-xs text-ink-400">
          {o.orderNumber} · placed {fmtDateTime(o.placedAt)}
        </span>
      </div>

      {sp.placed && o.status === "placed" ? (
        <div className="flex items-start gap-3 rounded-2xl border border-leaf-100 bg-leaf-50 p-4 animate-rise">
          <PartyPopper className="mt-0.5 size-5 shrink-0 text-leaf-600" />
          <div className="text-sm">
            <p className="font-semibold text-leaf-700">Order placed with {o.outlet.name}</p>
            <p className="text-ink-600">
              {o.paymentMethod === "cash" ? "Pay at the counter when you collect." : `Simulated payment of ${inr(o.total)} recorded — no real money moved.`} The outlet has been notified.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {/* Status hero */}
          <section
            className={cn(
              "rounded-[var(--radius-card)] p-5 text-white shadow-lift sm:p-6",
              h.tone === "leaf" && "bg-leaf-600",
              (h.tone === "brand" || h.tone === "warning") && "bg-ink-900",
              h.tone === "warning" && "ring-2 ring-amber-400/70",
              h.tone === "ink" && "bg-ink-800",
              h.tone === "danger" && "bg-nonveg",
            )}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/60">
              {live ? <span className="size-1.5 animate-pulse-soft rounded-full bg-brand-400" /> : null}
              {o.fulfilment === "pickup" ? <><Store className="size-3.5" /> Smart Slot pickup</> : <><Bike className="size-3.5" /> Campus delivery</>}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold leading-tight sm:text-3xl">{h.title}</h1>
            {h.body ? <p className="mt-1 text-white/80">{h.body}</p> : null}
            {live ? (
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
                  <Clock className="size-4" /> {o.fulfilment === "pickup" ? "Pickup" : "Dispatch"} {fmtTime(o.scheduledFor)} <span className="text-white/60">({relativeMinutes(o.scheduledFor)})</span>
                </span>
                {o.runningLate ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 font-semibold text-ink-900">
                    <AlertTriangle className="size-4" /> Running late
                  </span>
                ) : null}
                {o.fulfilment === "pickup" && o.outlet.locationName ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
                    <MapPin className="size-4" /> {o.outlet.locationName}
                  </span>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* Pickup QR on small screens sits right under the status */}
          {showQr ? <PickupToken o={o} className="lg:hidden" /> : null}

          {/* Delivery */}
          {o.fulfilment === "delivery" && o.deliveryLocation ? (
            <section className="space-y-4 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">Delivery to {o.deliveryLocation.name}</h2>
                {o.assignment ? <DeliveryStatusPill status={o.assignment.status as DeliveryStatus} /> : live ? <Badge tone="warning" dot>Awaiting partner</Badge> : null}
              </div>
              {o.deliveryOtp && live ? (
                <div className="flex items-center gap-4 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50 p-4">
                  <KeyRound className="size-6 shrink-0 text-brand-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Delivery code</p>
                    <p className="font-mono text-3xl font-bold tracking-[0.3em] text-ink-900">{o.deliveryOtp}</p>
                    <p className="text-xs text-ink-600">Share it only when the partner hands you the food. They can&apos;t mark it delivered without it.</p>
                  </div>
                </div>
              ) : null}
              {o.assignment ? (
                <p className="text-sm text-ink-700">
                  <b>{o.assignment.partnerName}</b> · {o.assignment.vehicle} · {(o.assignment.distanceM / 1000).toFixed(1)} km route
                </p>
              ) : null}
              <RouteMap
                from={{ x: o.outlet.mapX, y: o.outlet.mapY, label: o.outlet.name.split(" ").slice(0, 2).join(" ") }}
                to={{ x: o.deliveryLocation.mapX, y: o.deliveryLocation.mapY, label: o.deliveryLocation.name.replace(/\s*\(.*\)/, "") }}
                progress={deliveryProgress(o.assignment?.status, o.assignment?.simProgress ?? 0)}
              />
              {o.deliveryNote ? <p className="text-xs text-ink-500">Your note: “{o.deliveryNote}”</p> : null}
            </section>
          ) : null}

          {/* Items & bill */}
          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <Link href={`/outlets/${o.outlet.slug}`} className="font-display text-lg font-semibold hover:text-brand-700">{o.outlet.name}</Link>
              <OrderStatusPill status={o.status} fulfilment={o.fulfilment} />
            </div>
            <ul className="mt-3 divide-y divide-sand">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <span className="flex min-w-0 gap-2">
                    <VegMark veg={i.isVeg} className="mt-0.5" />
                    <span className="min-w-0">
                      <span className="text-ink-900">{i.quantity} × {i.name}</span>
                      {i.variant ? <span className="text-ink-500"> · {i.variant}</span> : null}
                      {i.addons.length ? <span className="block text-xs text-ink-500">+ {i.addons.map((a) => a.name).join(", ")}</span> : null}
                      {i.instructions ? <span className="block text-xs italic text-ink-500">“{i.instructions}”</span> : null}
                    </span>
                  </span>
                  <span className="tabular text-ink-900">{inr(i.lineTotal)}</span>
                </li>
              ))}
            </ul>
            {o.specialInstructions ? <p className="mt-2 rounded-xl bg-cream p-2.5 text-xs text-ink-600">Kitchen note: {o.specialInstructions}</p> : null}
            <dl className="mt-3 space-y-1.5 border-t border-sand pt-3 text-sm">
              <Bill label="Item total" value={o.subtotal} />
              {o.discount > 0 ? <Bill label={`Promo${o.promoCode ? ` (${o.promoCode})` : ""}`} value={-o.discount} /> : null}
              {o.mealPassDiscount > 0 ? <Bill label="Meal Pass" value={-o.mealPassDiscount} /> : null}
              {o.packagingFee > 0 ? <Bill label="Packaging" value={o.packagingFee} /> : null}
              <Bill label="Platform fee" value={o.serviceFee} />
              {o.fulfilment === "delivery" ? <Bill label="Delivery fee" value={o.deliveryFee} /> : null}
              <Bill label="Taxes" value={o.tax} />
              {o.coinsRedeemed > 0 ? <Bill label="Coins" value={-o.coinsRedeemed} /> : null}
              <div className="flex justify-between border-t border-dashed border-sand-dark pt-2 text-base font-bold">
                <dt>Total</dt>
                <dd className="tabular">{inr(o.total)}</dd>
              </div>
            </dl>
            <div className="mt-4 space-y-1.5 rounded-xl bg-cream p-3 text-xs text-ink-600">
              {o.payments.map((p) => (
                <p key={p.reference} className="flex flex-wrap items-center gap-x-2">
                  <ShieldCheck className="size-3.5 text-ink-400" />
                  {PAYMENT_METHOD_LABEL[p.method as PaymentMethod] ?? p.method} · {inr(p.amount)} · <b>{p.status}</b>
                  <span className="text-ink-400">ref {p.reference}{p.provider === "demo_simulated" ? " · simulated, no gateway" : ""}</span>
                </p>
              ))}
              <p>Payment status: <b>{PAYMENT_STATUS_LABEL[o.paymentStatus] ?? o.paymentStatus}</b></p>
              {o.refunds.map((r) => (
                <p key={r.id}>
                  Refund {inr(r.amount)} · <b>{r.status}</b> · {r.reason}
                  {r.note ? ` — ${r.note}` : ""}
                </p>
              ))}
            </div>
          </section>

          {o.status === "completed" && !o.rating ? <RateOrder orderId={o.id} outletName={o.outlet.name} /> : null}
          {o.rating ? (
            <p className="text-sm text-ink-600">
              You rated this order <b>{o.rating}/5</b>
              {o.review ? ` — “${o.review}”` : ""}.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {o.canCancel.ok ? <CancelOrder orderId={o.id} windowMin={o.cancelWindowMin} stuck={o.stuckUnaccepted} /> : null}
            {o.status === "completed" && o.paymentStatus === "paid" && !openRefund ? <RefundRequest orderId={o.id} /> : null}
            <SupportButton orderId={o.id} orderNumber={o.orderNumber} />
          </div>
          {!o.canCancel.ok && o.status === "placed" ? <p className="text-xs text-ink-500">{o.canCancel.reason}</p> : null}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          {showQr ? <PickupToken o={o} className="hidden lg:block" /> : null}
          {o.fulfilment === "pickup" && o.tokenStatus === "used" ? (
            <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-leaf-100 bg-leaf-50 p-4 text-sm text-leaf-700">
              <CheckCircle2 className="size-5" /> Pickup code used — this QR can&apos;t be scanned again.
            </div>
          ) : null}
          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <h2 className="mb-4 flex items-center gap-2 font-display text-base font-semibold"><ReceiptText className="size-4 text-brand-600" /> Progress</h2>
            <OrderTracker
              status={o.status}
              fulfilment={o.fulfilment}
              times={{ placed: o.placedAt, accepted: o.acceptedAt, preparing: o.preparingAt, ready: o.readyAt, out_for_delivery: o.outForDeliveryAt, completed: o.completedAt }}
              cancelled={o.status === "cancelled" ? { at: o.cancelledAt, reason: o.cancelReason } : undefined}
            />
          </section>
          {o.history.length ? (
            <details className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 text-sm shadow-card">
              <summary className="cursor-pointer font-semibold text-ink-800">Activity log ({o.history.length})</summary>
              <ul className="mt-3 space-y-2 text-xs">
                {o.history.map((e, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-16 shrink-0 tabular text-ink-400">{fmtTime(e.at)}</span>
                    <span className="text-ink-700">
                      {e.from ? `${e.from} → ` : ""}<b>{e.to}</b>
                      {e.role ? <span className="text-ink-400"> · {e.role}</span> : null}
                      {e.note ? <span className="block text-ink-500">{e.note}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function PickupToken({ o, className }: { o: StudentOrderView; className?: string }) {
  const ready = o.status === "ready";
  return (
    <section className={cn("rounded-[var(--radius-card)] border-2 bg-white p-5 text-center shadow-card", ready ? "border-leaf-500" : "border-sand-dark/60", className)}>
      <p className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-500">
        <QrCode className="size-4" /> Pickup pass
      </p>
      {/* SVG generated on the server by the qrcode library from this order's single-use token. */}
      <div className="mx-auto mt-3 w-full max-w-[220px] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: o.qrSvg ?? "" }} />
      <p className="mt-3 text-xs text-ink-500">Or tell the counter this code</p>
      <p className="font-mono text-2xl font-bold tracking-[0.25em] text-ink-900">{o.shortCode}</p>
      <p className={cn("mt-3 rounded-xl px-3 py-2 text-xs font-semibold", ready ? "bg-leaf-50 text-leaf-700" : "bg-cream text-ink-600")}>
        {ready ? "Your order is ready — show this at the counter." : "Show this once your order is ready. It works once and only for this order."}
      </p>
    </section>
  );
}

function Bill({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-600">{label}</dt>
      <dd className={cn("tabular", value < 0 ? "font-semibold text-leaf-700" : "text-ink-900")}>{value < 0 ? `−${inr(-value)}` : value === 0 ? "Free" : inr(value)}</dd>
    </div>
  );
}
