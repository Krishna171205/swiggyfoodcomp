import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Bike, Star } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { dispatchBoard, type JobCard } from "@/server/services/delivery";
import { PageHeader } from "@/components/ui/card";
import { AssignButton, LiveAssignmentActions, PartnerOnlineSwitch, type PartnerOption } from "@/components/admin/dispatch-actions";
import { DELIVERY_STATUS_LABEL, type DeliveryStatus } from "@/lib/constants";
import { fmtTime, relativeMinutes } from "@/lib/time";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Dispatch" };

type Live = JobCard & { partnerName: string; partnerId: string; delayed: boolean };
type Ended = Live & { endedAt: Date; reason: string | null };

const COLUMNS: { key: string; label: string; statuses: DeliveryStatus[] }[] = [
  { key: "assigned", label: "Assigned", statuses: ["assigned", "accepted"] },
  { key: "at_merchant", label: "At merchant", statuses: ["at_merchant"] },
  { key: "picked_up", label: "Picked up", statuses: ["picked_up"] },
  { key: "en_route", label: "En route", statuses: ["en_route", "at_customer"] },
];

export default async function AdminDeliveries() {
  const { db } = await adminRequest();
  const board = await dispatchBoard(db, null);
  const partners: PartnerOption[] = board.partners.map((p) => ({ id: p.id, name: p.full_name, online: p.is_online, active: p.status === "active", busyWith: p.active_job }));
  const delivered = board.ended.filter((e) => e.status === "delivered") as Ended[];
  const failed = board.ended.filter((e) => e.status === "failed") as Ended[];

  return (
    <div className="space-y-6">
      <PageHeader title="Dispatch" subtitle="Campus delivery in one view. Partners accept offers or pick from the open pool; you can assign, reassign or unassign before pickup. Routes are simulated — no live GPS is connected." />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-500">
          <span>
            {board.unassigned.length} unassigned · {board.live.length} in progress · {delivered.length} delivered and {failed.length} failed in the last 24h
          </span>
          <span className="hidden items-center gap-1 font-semibold text-ink-400 sm:inline-flex 2xl:hidden" aria-hidden>
            Scroll sideways for all columns <ArrowRight className="size-3.5" />
          </span>
        </div>
        <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" tabIndex={0} aria-label="Dispatch board">
          <div className="grid grid-cols-[repeat(7,minmax(196px,1fr))] gap-3">
            <Column title="Unassigned" count={board.unassigned.length} tone="brand">
              {board.unassigned.map((j) => (
                <JobTile key={j.orderId} job={j} delayed={j.delayed}>
                  <p className="text-[11px] text-ink-500">Kitchen: {j.orderStatus.replaceAll("_", " ")} · due {fmtTime(j.readyBy)}</p>
                  <div className="mt-2"><AssignButton orderId={j.orderId} orderNumber={j.orderNumber} partners={partners} /></div>
                </JobTile>
              ))}
            </Column>
            {COLUMNS.map((c) => {
              const jobs = (board.live as Live[]).filter((j) => c.statuses.includes(j.status as DeliveryStatus));
              return (
                <Column key={c.key} title={c.label} count={jobs.length}>
                  {jobs.map((j) => (
                    <JobTile key={j.assignmentId} job={j} delayed={j.delayed}>
                      <p className="text-xs font-semibold text-ink-800">{j.partnerName}</p>
                      <p className="text-[11px] text-ink-500">{DELIVERY_STATUS_LABEL[j.status as DeliveryStatus]}{j.status === "assigned" ? " · awaiting reply" : ""}</p>
                      <div className="mt-2">
                        <LiveAssignmentActions assignmentId={j.assignmentId!} orderNumber={j.orderNumber} partnerId={j.partnerId} status={j.status} partners={partners} />
                      </div>
                    </JobTile>
                  ))}
                </Column>
              );
            })}
            <Column title="Delivered · 24h" count={delivered.length} tone="success">
              {delivered.map((j) => (
                <JobTile key={j.assignmentId} job={j}>
                  <p className="text-[11px] text-ink-500">{j.partnerName} · {relativeMinutes(j.endedAt)}</p>
                </JobTile>
              ))}
            </Column>
            <Column title="Failed · 24h" count={failed.length} tone="danger">
              {failed.map((j) => (
                <JobTile key={j.assignmentId} job={j}>
                  <p className="text-[11px] text-ink-500">{j.partnerName} · {relativeMinutes(j.endedAt)}</p>
                  {j.reason ? <p className="mt-1 text-[11px] text-red-700">{j.reason}</p> : null}
                </JobTile>
              ))}
            </Column>
          </div>
        </div>
      </div>

      <section>
        <h2 className="mb-3 font-display text-lg font-semibold">Delivery partners</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {board.partners.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card">
              <div className={cn("grid size-10 shrink-0 place-items-center rounded-full", p.is_online ? "bg-leaf-50 text-leaf-700" : "bg-ink-100 text-ink-500")}><Bike className="size-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.full_name}</p>
                <p className="truncate text-xs text-ink-500">
                  {p.status !== "active" ? "Suspended" : p.is_online ? (p.active_job ? `On ${p.active_job} · ${DELIVERY_STATUS_LABEL[p.active_status as DeliveryStatus] ?? ""}` : "Online · free") : "Offline"}
                </p>
                <p className="flex items-center gap-1 text-[11px] text-ink-400"><Star className="size-3" /> {Number(p.rating).toFixed(1)} · {p.vehicle_type.replace("_", " ")} · {p.today_n} delivered (24h)</p>
              </div>
              <PartnerOnlineSwitch partnerId={p.id} name={p.full_name} online={p.is_online} disabled={p.status !== "active"} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-400">Switching a partner online here is for demo dispatching; partners normally go online from their own app.</p>
      </section>
    </div>
  );
}

function Column({ title, count, tone, children }: { title: string; count: number; tone?: "brand" | "success" | "danger"; children: React.ReactNode }) {
  return (
    <section className="flex min-h-64 flex-col rounded-2xl bg-sand/60 p-2" aria-label={title}>
      <h3 className="flex items-center justify-between px-1.5 py-1 text-xs font-semibold uppercase tracking-wider text-ink-600">
        {title}
        <span className={cn("rounded-full px-1.5 text-[11px] font-bold", count && tone === "brand" ? "bg-brand-500 text-white" : count && tone === "danger" ? "bg-red-600 text-white" : "bg-white text-ink-600")}>{count}</span>
      </h3>
      <div className="mt-1 flex-1 space-y-2">{children}{!count ? <p className="px-1.5 py-4 text-center text-xs text-ink-400">Nothing here</p> : null}</div>
    </section>
  );
}

function JobTile({ job, delayed, children }: { job: JobCard; delayed?: boolean; children?: React.ReactNode }) {
  return (
    <article className={cn("rounded-xl border bg-white p-3 text-sm shadow-sm", delayed ? "border-red-300" : "border-sand-dark/50")}>
      <div className="flex items-center justify-between gap-2">
        <Link href={`/admin/orders/${job.orderId}`} className="whitespace-nowrap font-semibold hover:text-brand-600">{job.orderNumber}</Link>
        <span className="text-[11px] tabular text-ink-500">{inr(job.earnings)}</span>
      </div>
      {delayed ? <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-red-700"><AlertTriangle className="size-3" /> Running late</p> : null}
      <p className="mt-1 truncate text-xs text-ink-700">{job.outletName}</p>
      <p className="truncate text-xs text-ink-500">→ {job.dropName} · {job.distanceM} m</p>
      <div className="mt-1.5">{children}</div>
    </article>
  );
}
