import Link from "next/link";
import { ChevronRight, QrCode, Bike, AlertTriangle } from "lucide-react";
import type { OrderListItem } from "@/server/services/orders";
import { trackerSteps, statusLabel, isRunningLate } from "@/lib/order-state";
import { fmtTime, relativeMinutes } from "@/lib/time";
import { FoodImage } from "@/components/shared/food-image";
import { cn } from "@/lib/cn";

/** Live order summary. `tone="glass"` is for placing it on the dark home hero. */
export function ActiveOrderCard({ order, tone = "dark" }: { order: OrderListItem; tone?: "dark" | "glass" }) {
  const steps = trackerSteps(order.fulfilment);
  const idx = Math.max(0, steps.indexOf(order.status));
  const ready = order.status === "ready" && order.fulfilment === "pickup";
  const late = isRunningLate(order.status, order.scheduledFor, new Date());
  const mode = order.fulfilment === "pickup" ? "Pickup" : "Delivery";
  const title = late && order.status === "placed" ? "Not accepted yet" : statusLabel(order.status, order.fulfilment);
  return (
    <Link
      href={`/orders/${order.id}`}
      className={cn(
        "block rounded-[var(--radius-card)] p-4 text-white transition",
        ready
          ? "bg-leaf-600 shadow-card hover:shadow-lift"
          : tone === "glass"
            ? "bg-white/[0.07] ring-1 ring-inset ring-white/15 backdrop-blur-md hover:bg-white/[0.11]"
            : "bg-ink-900 shadow-card hover:shadow-lift",
      )}
    >
      <div className="flex items-center gap-3">
        <FoodImage src={order.bannerUrl} alt="" className="size-12 shrink-0 rounded-xl" sizes="48px" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/60">
            <span className="size-1.5 shrink-0 animate-pulse-soft rounded-full bg-brand-400" aria-hidden /> <span className="truncate">Live · {order.orderNumber}</span>
            {late ? (
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] tracking-normal text-ink-900 normal-case">
                <AlertTriangle className="size-3" aria-hidden /> Running late
              </span>
            ) : null}
          </div>
          <div className="truncate font-display text-base font-semibold">{title}</div>
          <div className="truncate text-xs text-white/70">
            {order.outletName} · {order.status === "ready" ? `${mode} now` : late ? `${mode} slot was ${fmtTime(order.scheduledFor)}` : `${mode} at ${fmtTime(order.scheduledFor)} (${relativeMinutes(order.scheduledFor)})`}
          </div>
        </div>
        {ready ? <QrCode className="size-7 shrink-0" /> : order.fulfilment === "delivery" ? <Bike className="size-6 shrink-0 text-white/70" /> : <ChevronRight className="size-5 shrink-0 text-white/60" />}
      </div>
      <div className="mt-3 flex gap-1" aria-hidden>
        {steps.map((s, i) => (
          <span key={s} className={cn("h-1.5 flex-1 rounded-full", i <= idx ? (ready ? "bg-white" : "bg-brand-500") : "bg-white/15")} />
        ))}
      </div>
      {ready ? <div className="mt-2 text-xs font-semibold">Tap to show your pickup QR at the counter</div> : null}
    </Link>
  );
}
