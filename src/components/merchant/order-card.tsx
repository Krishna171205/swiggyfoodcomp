"use client";

import Link from "next/link";
import { toast } from "sonner";
import { Bike, Check, ChefHat, Clock, CookingPot, Store, X, BellRing } from "lucide-react";
import type { BoardOrder } from "@/server/services/merchant";
import { orderTransitionAction } from "@/app/actions/merchant";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Badge, type Tone } from "@/components/ui/badge";
import { VegMark } from "@/components/shared/veg-mark";
import { OrderStatusPill } from "@/components/shared/status-pill";
import { RISK_LABEL } from "@/lib/kitchen";
import { PAYMENT_METHOD_LABEL, DELIVERY_STATUS_LABEL, type PaymentMethod, type DeliveryStatus } from "@/lib/constants";
import { fmtTime, relativeMinutes } from "@/lib/time";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { VerifyCode } from "./verify-code";

const RISK_TONE: Record<BoardOrder["risk"], Tone> = { scheduled: "neutral", start_now: "warning", at_risk: "danger", late: "danger", waiting_pickup: "success" };

export const REJECT_REASONS = ["Item out of stock", "Kitchen too busy for this slot", "Closing early", "Can't make this customisation", "Other"] as const;

export function OrderActions({ order, outletId, compact }: { order: BoardOrder | { id: string; status: BoardOrder["status"]; fulfilment: BoardOrder["fulfilment"]; delivery: BoardOrder["delivery"] }; outletId: string; compact?: boolean }) {
  const move = useAction(orderTransitionAction, { success: (d) => `${d.orderNumber}: ${d.label}` });
  const size = compact ? "sm" : "md";
  const reject = (label: string) => (
    <ConfirmButton
      variant="ghost"
      size={size}
      icon={<X className="size-4" />}
      title={order.status === "placed" ? "Reject this order?" : "Cancel this order?"}
      description="The student is notified with your reason. Simulated payments are refunded automatically and the slot is released."
      confirmLabel={label}
      confirmVariant="danger"
      reason="required"
      reasonOptions={REJECT_REASONS}
      onConfirm={async (reason) => {
        const r = await orderTransitionAction(order.id, "cancelled", reason);
        if (!r.ok) {
          toast.error(r.error);
          return false;
        }
        toast.success(`${r.data.orderNumber} cancelled`);
      }}
    >
      {label}
    </ConfirmButton>
  );

  switch (order.status) {
    case "placed":
      return (
        <div className="flex flex-wrap gap-2">
          <Button size={size} icon={<Check className="size-4" />} loading={move.pending} onClick={() => move.run(order.id, "accepted")}>Accept</Button>
          {reject("Reject")}
        </div>
      );
    case "accepted":
      return (
        <div className="flex flex-wrap gap-2">
          <Button size={size} variant="dark" icon={<CookingPot className="size-4" />} loading={move.pending} onClick={() => move.run(order.id, "preparing")}>Start preparing</Button>
          {reject("Cancel")}
        </div>
      );
    case "preparing":
      return (
        <div className="flex flex-wrap gap-2">
          <Button size={size} variant="success" icon={<BellRing className="size-4" />} loading={move.pending} onClick={() => move.run(order.id, "ready")}>Mark ready</Button>
          {reject("Cancel")}
        </div>
      );
    case "ready":
      if (order.fulfilment === "pickup") return <VerifyCode outletId={outletId} label="Verify pickup & hand over" size={size} variant="success" />;
      return order.delivery && order.delivery.status !== "assigned" ? (
        <VerifyCode outletId={outletId} label={`Verify ${order.delivery.partnerName.split(" ")[0]}'s handoff code`} size={size} variant="success" />
      ) : (
        <p className="text-xs font-semibold text-amber-700">{order.delivery ? `${order.delivery.partnerName} assigned — waiting for them to accept` : "Waiting for a delivery partner (dispatch by admin)"}</p>
      );
    default:
      return null;
  }
}

export function OrderCard({ order, outletId }: { order: BoardOrder; outletId: string }) {
  const live = ["placed", "accepted", "preparing", "ready"].includes(order.status);
  return (
    <article
      className={cn(
        "flex flex-col rounded-[var(--radius-card)] border bg-white p-4 shadow-card",
        order.status === "placed" ? "border-brand-300 ring-2 ring-brand-100" : order.risk === "late" || order.risk === "at_risk" ? "border-red-200" : "border-sand-dark/60",
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/merchant/orders/${order.id}`} className="font-display text-lg font-semibold hover:text-brand-700">{order.orderNumber}</Link>
          <p className="text-sm text-ink-600">{order.customer}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <OrderStatusPill status={order.status} fulfilment={order.fulfilment} />
          {live ? <Badge tone={RISK_TONE[order.risk]}>{RISK_LABEL[order.risk]}</Badge> : null}
        </div>
      </header>

      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold", order.fulfilment === "pickup" ? "bg-ink-900 text-white" : "bg-brand-500 text-white")}>
          {order.fulfilment === "pickup" ? <Store className="size-3.5" /> : <Bike className="size-3.5" />}
          {order.fulfilment === "pickup" ? "Pickup" : `Delivery → ${order.dropName ?? "campus"}`}
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-sand px-2 py-1 font-semibold text-ink-800">
          <Clock className="size-3.5" /> {fmtTime(order.scheduledFor)} {/* Relative time can tick over between server render and hydration. */}
          <span className="font-normal text-ink-500" suppressHydrationWarning>({relativeMinutes(order.scheduledFor)})</span>
        </span>
        {live && order.status !== "ready" ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-sand px-2 py-1 text-ink-700">
            <ChefHat className="size-3.5" /> start by {fmtTime(order.prepStartBy)}
          </span>
        ) : null}
      </div>

      <ul className="mt-3 flex-1 space-y-1.5 text-sm">
        {order.items.map((i, k) => (
          <li key={k} className="flex gap-2">
            <VegMark veg={i.isVeg} className="mt-0.5" />
            <span className="min-w-0">
              <b className="tabular">{i.quantity}×</b> {i.name}
              {i.variant ? <span className="text-ink-500"> · {i.variant}</span> : null}
              {i.addons.length ? <span className="block text-xs text-ink-500">+ {i.addons.join(", ")}</span> : null}
              {i.instructions ? <span className="block text-xs font-medium text-amber-800">“{i.instructions}”</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {order.instructions ? <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900">Note: {order.instructions}</p> : null}
      {order.cancelReason ? <p className="mt-2 rounded-lg bg-red-50 px-2 py-1.5 text-xs text-red-800">Cancelled: {order.cancelReason}</p> : null}
      {order.delivery ? (
        <p className="mt-2 text-xs text-ink-600">
          Partner: <b>{order.delivery.partnerName}</b> · {DELIVERY_STATUS_LABEL[order.delivery.status as DeliveryStatus] ?? order.delivery.status}
        </p>
      ) : null}

      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-sand pt-3">
        <span className="text-xs text-ink-500">
          <b className="text-sm text-ink-900 tabular">{inr(order.foodValue)}</b> food · {PAYMENT_METHOD_LABEL[order.paymentMethod as PaymentMethod] ?? order.paymentMethod}
          {order.paymentMethod === "cash" && order.status !== "completed" ? <b className="ml-1 text-amber-700">collect {inr(order.total)}</b> : null}
        </span>
        <OrderActions order={order} outletId={outletId} compact />
      </footer>
    </article>
  );
}
