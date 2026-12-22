import Link from "next/link";
import { ArrowDown, Clock, Package, Store, MapPin, ChevronRight, AlertTriangle } from "lucide-react";
import type { JobCard as Job } from "@/server/services/delivery";
import { DeliveryStatusPill } from "@/components/shared/status-pill";
import { fmtTime, relativeMinutes } from "@/lib/time";
import { inr } from "@/lib/money";
import type { DeliveryStatus } from "@/lib/constants";
import { cn } from "@/lib/cn";

/** Summary of a delivery job: where from, where to, what, how far, and what it pays. */
export function JobCard({ job, href, children, highlight }: { job: Job; href?: string; children?: React.ReactNode; highlight?: boolean }) {
  const ended = ["delivered", "cancelled", "failed", "declined"].includes(job.status);
  const overdue = !ended && job.deliverBy ? new Date(job.deliverBy) < new Date() : false;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-lg font-semibold">{job.orderNumber}</span>
            {job.status !== "open" ? <DeliveryStatusPill status={job.status as DeliveryStatus} /> : null}
            {overdue ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <AlertTriangle className="size-3" aria-hidden /> Past deliver-by
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-500"><Package className="size-3.5" /> {job.itemCount} item{job.itemCount === 1 ? "" : "s"} · {job.items}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-xl font-semibold text-leaf-700">{inr(job.earnings)}</p>
          <p className="text-[11px] text-ink-500">demo earning</p>
        </div>
      </div>
      <ol className="mt-3 space-y-1 text-sm">
        <li className="flex items-start gap-2"><Store className="mt-0.5 size-4 shrink-0 text-ink-400" /><span><span className="font-semibold">{job.outletName}</span> <span className="text-ink-500">· {job.pickupName}</span></span></li>
        <li className="pl-1 text-ink-300"><ArrowDown className="size-3.5" /></li>
        <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-leaf-600" /><span><span className="font-semibold">{job.dropName}</span> <span className="text-ink-500">· for {job.customerFirstName}</span>{job.dropNote ? <span className="block text-xs italic text-ink-500">“{job.dropNote}”</span> : null}</span></li>
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-600">
        <span>{job.distanceM.toLocaleString("en-IN")} m</span>
        <span className="flex items-center gap-1"><Clock className="size-3.5" /> Ready {fmtTime(job.readyBy)} ({relativeMinutes(job.readyBy)})</span>
        {job.deliverBy ? <span className={cn(overdue && "font-semibold text-amber-800")}>Deliver by {fmtTime(job.deliverBy)}</span> : null}
      </div>
    </>
  );
  return (
    <article className={cn("rounded-[var(--radius-card)] border bg-white p-4 shadow-card", highlight ? "border-brand-300 ring-2 ring-brand-100" : "border-sand-dark/60")}>
      {href ? (
        <Link href={href} className="block">
          {body}
          <span className="mt-3 flex items-center justify-end gap-1 text-sm font-semibold text-brand-600">Open job <ChevronRight className="size-4" /></span>
        </Link>
      ) : body}
      {children ? <div className="mt-3 border-t border-sand pt-3">{children}</div> : null}
    </article>
  );
}
