import type { Metadata } from "next";
import Link from "next/link";
import { Clock, ExternalLink, Mail, MapPin, Phone, Store } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { listMerchants } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge, type Tone } from "@/components/ui/badge";
import { LinkTabs } from "@/components/ui/link-tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { MerchantActions } from "@/components/admin/merchant-actions";
import { fmtDate, fmtDateTime } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Merchants" };

const STATUSES = ["pending", "approved", "suspended", "rejected"] as const;
const TONE: Record<string, Tone> = { pending: "warning", approved: "success", suspended: "danger", rejected: "neutral" };
const LABEL: Record<string, string> = { pending: "Pending review", approved: "Approved", suspended: "Suspended", rejected: "Rejected" };

export default async function AdminMerchants({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [sp, { db }] = await Promise.all([searchParams, adminRequest()]);
  const all = await listMerchants(db);
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "all";
  const rows = status === "all" ? all : all.filter((m) => m.status === status);
  const count = (s: string) => all.filter((m) => m.status === s).length;

  return (
    <div>
      <PageHeader title="Merchants" subtitle="Review outlet applications, set commission, and suspend or reactivate businesses. Every decision is audited and the merchant is notified." />
      <LinkTabs
        active={status}
        tabs={[
          { key: "all", label: "All", href: "/admin/merchants", count: all.length },
          ...STATUSES.map((s) => ({ key: s, label: LABEL[s], href: `/admin/merchants?status=${s}`, count: count(s) })),
        ]}
      />
      <div className="mt-4 space-y-4">
        {rows.length ? rows.map((m) => (
          <article key={m.id} className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-semibold">{m.business_name}</h2>
                  <Badge tone={TONE[m.status]} dot>{LABEL[m.status]}</Badge>
                  <Badge>{m.business_category}</Badge>
                </div>
                <p className="mt-1 text-sm text-ink-600">{m.contact_name} · applied {fmtDate(m.created_at)}</p>
              </div>
              <MerchantActions id={m.id} name={m.business_name} status={m.status} commission={m.commission_rate} />
            </div>
            <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Detail icon={<Mail />} label="Email">{m.email}</Detail>
              <Detail icon={<Phone />} label="Phone">{m.phone}</Detail>
              <Detail icon={<MapPin />} label="Proposed location">{m.proposed_location ?? "—"}</Detail>
              <Detail icon={<Clock />} label="Hours">{m.operating_hours ?? "—"}</Detail>
            </dl>
            <p className="mt-2 text-xs text-ink-500">
              Fulfilment: {m.fulfilment_methods.length ? m.fulfilment_methods.join(" + ") : "—"}
              {m.reviewed_at ? ` · Reviewed ${fmtDateTime(m.reviewed_at)}${m.reviewer ? ` by ${m.reviewer}` : ""}` : ""}
            </p>
            {m.rejection_reason ? <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">Reason given: {m.rejection_reason}</p> : null}
            {m.outlets.length ? (
              <div className="mt-4 overflow-x-auto rounded-xl border border-sand">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="bg-sand/50 text-left text-[11px] uppercase tracking-wider text-ink-500">
                    <tr><th className="px-3 py-2 font-semibold">Outlet</th><th className="px-3 py-2 font-semibold">Status</th><th className="px-3 py-2 text-right font-semibold">Menu items</th><th className="px-3 py-2 text-right font-semibold">Orders (30d)</th><th className="px-3 py-2 text-right font-semibold">Completed GMV (30d)</th></tr>
                  </thead>
                  <tbody>
                    {m.outlets.map((o) => (
                      <tr key={o.id} className="border-t border-sand">
                        <td className="px-3 py-2 font-medium">
                          {o.status === "active" ? <Link href={`/outlets/${o.slug}`} className="inline-flex items-center gap-1 hover:text-brand-600">{o.name} <ExternalLink className="size-3" /></Link> : o.name}
                        </td>
                        <td className="px-3 py-2"><Badge tone={o.status === "active" ? "success" : o.status === "pending" ? "warning" : "danger"}>{o.status}</Badge></td>
                        <td className="px-3 py-2 text-right tabular">{o.items}</td>
                        <td className="px-3 py-2 text-right tabular">{o.orders_30d}</td>
                        <td className="px-3 py-2 text-right tabular">{inr(o.gmv_30d)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-3 text-sm text-ink-500">No outlet created yet.</p>}
          </article>
        )) : <EmptyState icon={<Store />} title="Nothing here" body={status === "pending" ? "No applications are waiting for review." : "No merchants with this status."} />}
      </div>
    </div>
  );
}

function Detail({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <span className="mt-0.5 text-ink-400 [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">{label}</dt>
        <dd className="truncate text-ink-800">{children}</dd>
      </div>
    </div>
  );
}
