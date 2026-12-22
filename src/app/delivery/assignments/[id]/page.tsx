import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { deliveryRequest } from "@/server/delivery-context";
import { partnerAssignment } from "@/server/services/delivery";
import { JobCard } from "@/components/delivery/job-card";
import { JobFlow, OfferButtons } from "@/components/delivery/job-actions";
import { RouteMap } from "@/components/shared/route-map";
import { DELIVERY_FLOW } from "@/lib/delivery-state";
import { DELIVERY_STATUS_LABEL, type DeliveryStatus } from "@/lib/constants";
import { qrPayload } from "@/lib/codes";
import { fmtTime } from "@/lib/time";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { NotFoundPanel } from "@/components/shared/not-found-panel";

export const metadata: Metadata = { title: "Delivery job" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STEP_TIME: Partial<Record<DeliveryStatus, "accepted" | "atMerchant" | "pickedUp" | "enRoute" | "atCustomer" | "delivered">> = {
  accepted: "accepted", at_merchant: "atMerchant", picked_up: "pickedUp", en_route: "enRoute", at_customer: "atCustomer", delivered: "delivered",
};

export default async function DeliveryJob({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { actor, db, current }] = await Promise.all([params, deliveryRequest()]);
  if (!UUID.test(id)) return <NotFoundPanel title="Job not found" body="This delivery isn’t assigned to you, or it no longer exists." href="/delivery/assignments" cta="Your jobs" />;
  const a = await partnerAssignment(db, actor, id);
  if (!a) return <NotFoundPanel title="Job not found" body="This delivery isn’t assigned to you, or it no longer exists." href="/delivery/assignments" cta="Your jobs" />;
  const status = a.job.status as DeliveryStatus;
  const ended = ["delivered", "failed", "cancelled", "declined"].includes(status);
  const progress = status === "picked_up" ? 6 : status === "en_route" ? Math.max(10, a.job.simProgress) : status === "at_customer" || status === "delivered" ? 100 : 0;
  const qr = a.handoffToken ? await QRCode.toString(qrPayload(a.handoffToken), { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#17181C", light: "#FFFFFF" } }) : null;
  const flow: DeliveryStatus[] = DELIVERY_FLOW.filter((s) => s !== "assigned");
  const idx = flow.indexOf(status);

  return (
    <div className="space-y-5">
      <Link href="/delivery/assignments" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" /> Jobs</Link>

      {status === "delivered" ? (
        <div className="flex items-center gap-3 rounded-[var(--radius-card)] bg-leaf-600 p-4 text-white"><CheckCircle2 className="size-7" /><div><p className="font-display text-lg font-semibold">Delivered</p><p className="text-sm text-white/85">{a.times.delivered ? `at ${fmtTime(a.times.delivered)} · ` : ""}you earned {inr(a.job.earnings)} (demo)</p></div></div>
      ) : null}
      {status === "failed" || status === "cancelled" || status === "declined" ? (
        <div className="flex items-center gap-3 rounded-[var(--radius-card)] bg-ink-900 p-4 text-white"><XCircle className="size-7 text-red-400" /><div><p className="font-display text-lg font-semibold">{DELIVERY_STATUS_LABEL[status]}</p><p className="text-sm text-white/75">{a.failureReason ?? a.cancelReason ?? "No longer assigned to you."}</p></div></div>
      ) : null}

      <JobCard job={a.job} />

      {status === "assigned" ? (
        <div className="rounded-[var(--radius-card)] border border-brand-200 bg-brand-50 p-4">
          <p className="mb-3 text-sm font-semibold text-brand-800">Campus ops offered you this job.</p>
          <OfferButtons assignmentId={id} busy={current > 0} />
        </div>
      ) : null}

      {!ended && status !== "assigned" ? (
        <ol className="grid grid-cols-6 gap-1" aria-label="Delivery progress">
          {flow.map((s, i) => (
            <li key={s} className="min-w-0">
              <div className={cn("h-1.5 rounded-full", i <= idx ? "bg-brand-500" : "bg-sand-dark")} />
              <p className={cn("mt-1 truncate text-[10px] font-semibold", i === idx ? "text-ink-900" : "text-ink-400")}>{DELIVERY_STATUS_LABEL[s]}</p>
              {a.times[STEP_TIME[s]!] ? <p className="text-[10px] text-ink-400">{fmtTime(a.times[STEP_TIME[s]!]!)}</p> : null}
            </li>
          ))}
        </ol>
      ) : null}

      {a.handoffCode && (status === "accepted" || status === "at_merchant") ? (
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 text-center shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Handoff code for {a.job.outletName}</p>
          {qr ? <div className="mx-auto mt-3 w-44 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
          <p className="mt-3 font-mono text-3xl font-bold tracking-[0.3em]">{a.handoffCode}</p>
          <p className="mt-2 text-xs text-ink-500">Single use. The counter scans this (or types the code) to release the food to you.</p>
        </section>
      ) : null}

      {!ended && status !== "assigned" ? <JobFlow assignmentId={id} status={status} otpAttemptsLeft={a.otpAttemptsLeft} /> : null}

      {status !== "assigned" ? (
        <RouteMap from={{ x: a.job.pickupX, y: a.job.pickupY, label: a.job.pickupName }} to={{ x: a.job.dropX, y: a.job.dropY, label: a.job.dropName }} progress={progress} />
      ) : null}

      <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
        <h2 className="font-display text-base font-semibold">Activity</h2>
        <ol className="mt-2 space-y-1.5 text-sm">
          {a.history.map((h, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-16 shrink-0 text-xs tabular text-ink-500">{fmtTime(h.at)}</span>
              <span>{h.from === h.to ? "Note" : DELIVERY_STATUS_LABEL[h.to as DeliveryStatus] ?? h.to}{h.note ? <span className="block text-xs text-ink-500">{h.note}</span> : null}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
