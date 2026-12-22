"use client";

import { Layers } from "lucide-react";
import { startBatchAction } from "@/app/actions/merchant";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { fmtTime } from "@/lib/time";

type Batch = {
  orders: { id: string; orderNumber: string; scheduledFor: Date }[];
  windowStart: Date;
  windowEnd: Date;
  combined: { key: string; name: string; quantity: number; orderCount: number }[];
  sharedItemCount: number;
};

export function BatchCard({ batch, outletId }: { batch: Batch; outletId: string }) {
  const { run, pending } = useAction(startBatchAction);
  return (
    <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
            <Layers className="size-4 text-brand-600" /> {batch.orders.length} orders · slots {fmtTime(batch.windowStart)}–{fmtTime(batch.windowEnd)}
          </p>
          <p className="text-xs text-ink-500">{batch.orders.map((o) => o.orderNumber).join(", ")}</p>
        </div>
        <Button size="sm" loading={pending} onClick={() => run(outletId, batch.orders.map((o) => o.id))}>
          Start batch
        </Button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {batch.combined.map((c) => (
          <li key={c.key} className={c.orderCount > 1 ? "rounded-lg bg-white px-2 py-1 text-xs font-semibold text-ink-900 ring-1 ring-brand-200" : "rounded-lg bg-white/70 px-2 py-1 text-xs text-ink-600"}>
            {c.quantity}× {c.name}
            {c.orderCount > 1 ? <span className="ml-1 text-brand-600">({c.orderCount} orders)</span> : null}
          </li>
        ))}
      </ul>
      {batch.sharedItemCount ? <p className="mt-2 text-[11px] text-ink-500">{batch.sharedItemCount} dish{batch.sharedItemCount > 1 ? "es" : ""} shared across orders — cook them together. Each order keeps its own ticket and pickup code.</p> : null}
    </div>
  );
}
