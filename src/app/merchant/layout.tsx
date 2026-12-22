import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, ShieldAlert, Hourglass, XCircle } from "lucide-react";
import { merchantRequest } from "@/server/merchant-context";
import { boardCounts } from "@/server/services/merchant";
import { ConceptBanner } from "@/components/shared/concept-banner";
import { Logo } from "@/components/shared/logo";
import { SideNav, TopTabs, type NavItem } from "@/components/shared/dash-nav";
import { NotificationBell } from "@/components/shared/notification-bell";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { AcceptingControl, OutletSwitcher } from "@/components/merchant/outlet-controls";

export const metadata: Metadata = { title: { template: "%s · Merchant · Grabbit Campus", default: "Merchant" } };

export default async function MerchantLayout({ children }: { children: React.ReactNode }) {
  const m = await merchantRequest();
  const counts = m.outlet ? await boardCounts(m.db, m.outlet.id) : null;
  const nav: NavItem[] = [
    { href: "/merchant", label: "Overview", icon: "overview", exact: true },
    { href: "/merchant/orders", label: "Orders", icon: "orders", badge: counts?.placed || undefined },
    { href: "/merchant/menu", label: "Menu", icon: "menu" },
    { href: "/merchant/slots", label: "Smart Slots", icon: "slots" },
    { href: "/merchant/analytics", label: "Analytics", icon: "analytics" },
    { href: "/merchant/settings", label: "Outlet settings", icon: "settings" },
  ];
  const app = m.application;
  const outlet = m.outlet;

  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[256px_minmax(0,1fr)] lg:bg-[linear-gradient(to_right,#17181C_256px,transparent_256px)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto bg-ink-900 p-4 text-white lg:flex">
        <Link href="/merchant" className="px-1 pt-1"><Logo tone="light" /></Link>
        {outlet ? (
          <div className="space-y-2">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-white/40">{m.actor.role === "admin" ? "Viewing outlet (admin)" : "Your outlet"}</p>
            {m.outlets.length > 1 ? (
              <OutletSwitcher outlets={m.outlets} current={outlet.id} />
            ) : (
              <p className="px-1 font-display text-lg font-semibold">{outlet.name}</p>
            )}
          </div>
        ) : null}
        <SideNav items={nav} />
        <div className="mt-auto space-y-2 border-t border-white/10 pt-4 text-sm">
          {outlet && outlet.status === "active" ? (
            <Link href={`/outlets/${outlet.slug}`} target="_blank" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-white/60 hover:text-white">
              <ExternalLink className="size-4" /> Student view of outlet
            </Link>
          ) : null}
          {m.actor.role === "admin" ? (
            <Link href="/admin" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-white/60 hover:text-white">← Back to admin</Link>
          ) : null}
          <p className="truncate px-2 text-xs text-white/40">{m.actor.fullName} · {m.actor.email}</p>
          <SignOutButton variant="ghost" size="sm" className="w-full justify-start text-white/70 hover:bg-white/10 hover:text-white" />
        </div>
      </aside>

      <div className="min-w-0">
        <ConceptBanner />
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-sand-dark/60 bg-cream/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <Link href="/merchant" className="lg:hidden"><Logo compact /></Link>
          <div className="min-w-0 flex-1" />
          {outlet ? (
            <AcceptingControl outletId={outlet.id} accepting={outlet.isAcceptingOrders} closedUntil={outlet.closedUntil ? new Date(outlet.closedUntil).toISOString() : null} live={outlet.status === "active"} />
          ) : null}
          <NotificationBell unread={m.unread} />
          <div className="lg:hidden"><SignOutButton variant="ghost" size="sm" label="" /></div>
        </header>
        {outlet ? (
          <div className="border-b border-sand-dark/60 bg-white px-4 py-2 lg:hidden">
            {m.outlets.length > 1 ? <OutletSwitcher outlets={m.outlets} current={outlet.id} tone="light" /> : <p className="truncate text-sm font-semibold">{outlet.name}</p>}
          </div>
        ) : null}
        <TopTabs items={nav} />

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {app && app.status === "pending" && m.actor.role === "merchant" ? (
            <Notice tone="amber" icon={<Hourglass className="size-5" />} title="Your application is under review">
              The campus team reviews new outlets before they go live. Until then students can&apos;t see {outlet?.name ?? "your outlet"}, but you can build your menu and set up slots now.
            </Notice>
          ) : null}
          {app && app.status === "rejected" && m.actor.role === "merchant" ? (
            <Notice tone="red" icon={<XCircle className="size-5" />} title="Your application wasn't approved">
              {app.rejection_reason ? `Reason: ${app.rejection_reason}. ` : ""}Contact the campus team if you&apos;d like to re-apply.
            </Notice>
          ) : null}
          {outlet && outlet.status === "suspended" ? (
            <Notice tone="red" icon={<ShieldAlert className="size-5" />} title="This outlet is suspended">
              Students can&apos;t see or order from it. Contact the campus admin team.
            </Notice>
          ) : null}
          {outlet ? children : (
            <div className="rounded-[var(--radius-card)] border border-dashed border-sand-dark bg-white p-10 text-center">
              <h1 className="font-display text-xl font-semibold">No outlet linked to this account</h1>
              <p className="mt-1 text-sm text-ink-500">Ask the campus admin to add you as staff, or apply as a new outlet.</p>
              <Link href="/register?type=merchant" className="mt-4 inline-block text-sm font-semibold text-brand-600">Apply as an outlet →</Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function Notice({ tone, icon, title, children }: { tone: "amber" | "red"; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className={tone === "amber" ? "mb-6 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900" : "mb-6 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900"}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        <p className="opacity-90">{children}</p>
      </div>
    </div>
  );
}
