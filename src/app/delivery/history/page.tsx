import type { Metadata } from "next";
import { History } from "lucide-react";
import { deliveryRequest } from "@/server/delivery-context";
import { partnerHistory } from "@/server/services/delivery";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { DELIVERY_STATUS_LABEL, type DeliveryStatus } from "@/lib/constants";
import { fmtDateTime } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "History" };

export default async function DeliveryHistory() {
  const { actor, db } = await deliveryRequest();
  const rows = await partnerHistory(db, actor.id);
  const delivered = rows.filter((r) => r.status === "delivered");
  const earned = delivered.reduce((s, r) => s + r.earnings, 0);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold">History</h1>
        <p className="text-sm text-ink-500">{delivered.length} delivered · {inr(earned)} earned (demo figures, no payouts)</p>
      </div>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl border border-sand-dark/60 bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{r.order_number}</span>
                    <Badge tone={r.status === "delivered" ? "success" : r.status === "failed" ? "danger" : "neutral"}>{DELIVERY_STATUS_LABEL[r.status as DeliveryStatus] ?? r.status}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-ink-600">{r.outlet_name} → {r.drop_name}</p>
                  <p className="text-xs text-ink-500">{fmtDateTime(r.ended_at ?? r.assigned_at)} · {r.distance_m} m{r.minutes != null ? ` · ${r.minutes} min trip` : ""}</p>
                  {r.reason ? <p className="mt-1 text-xs text-ink-500">Reason: {r.reason}</p> : null}
                </div>
                <span className={r.status === "delivered" ? "font-semibold tabular text-leaf-700" : "tabular text-ink-400 line-through"}>{inr(r.earnings)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={<History />} title="No deliveries yet" body="Completed, failed and declined jobs show up here." />}
    </div>
  );
}
