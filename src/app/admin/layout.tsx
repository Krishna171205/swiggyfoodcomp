import type { Metadata } from "next";
import Link from "next/link";
import { Store, ShieldCheck } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { ConceptBanner } from "@/components/shared/concept-banner";
import { Logo } from "@/components/shared/logo";
import { SideNav, TopTabs, type NavItem } from "@/components/shared/dash-nav";
import { NotificationBell } from "@/components/shared/notification-bell";
import { SignOutButton } from "@/components/shared/sign-out-button";

export const metadata: Metadata = { title: { template: "%s · Admin · Grabbit Campus", default: "Admin" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { actor, counters: c, unread } = await adminRequest();
  const nav: NavItem[] = [
    { href: "/admin", label: "Overview", icon: "overview", exact: true },
    { href: "/admin/orders", label: "Orders & refunds", icon: "orders", badge: c.open_refunds + c.open_tickets || undefined },
    { href: "/admin/deliveries", label: "Dispatch", icon: "deliveries", badge: c.unassigned_deliveries || undefined },
    { href: "/admin/merchants", label: "Merchants", icon: "merchants", badge: c.pending_merchants || undefined },
    { href: "/admin/outlets", label: "Outlets", icon: "outlets" },
    { href: "/admin/users", label: "Users", icon: "users" },
    { href: "/admin/campuses", label: "Campus & zones", icon: "campuses" },
    { href: "/admin/promotions", label: "Promotions", icon: "promotions" },
    { href: "/admin/analytics", label: "Analytics", icon: "analytics" },
    { href: "/admin/settings", label: "Settings", icon: "settings" },
    { href: "/admin/audit-logs", label: "Audit log", icon: "audit" },
  ];

  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[256px_minmax(0,1fr)] lg:bg-[linear-gradient(to_right,#17181C_256px,transparent_256px)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto bg-ink-900 p-4 text-white lg:flex">
        <Link href="/admin" className="px-1 pt-1"><Logo tone="light" /></Link>
        <p className="flex items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-white/40"><ShieldCheck className="size-3.5" /> Campus operations</p>
        <SideNav items={nav} />
        <div className="mt-auto space-y-2 border-t border-white/10 pt-4 text-sm">
          <Link href="/merchant" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-white/60 hover:text-white">
            <Store className="size-4" /> Open merchant console
          </Link>
          <p className="truncate px-2 text-xs text-white/40">{actor.fullName} · {actor.email}</p>
          <SignOutButton variant="ghost" size="sm" className="w-full justify-start text-white/70 hover:bg-white/10 hover:text-white" />
        </div>
      </aside>

      <div className="min-w-0">
        <ConceptBanner />
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-sand-dark/60 bg-cream/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <Link href="/admin" className="lg:hidden"><Logo compact /></Link>
          <span className="rounded-full bg-ink-900 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white lg:hidden">Admin</span>
          <div className="min-w-0 flex-1" />
          <span className="hidden text-sm text-ink-500 sm:block">
            {c.active_orders} active orders · {c.partners_online}/{c.partners_total} partners online
          </span>
          <NotificationBell unread={unread} />
          <div className="lg:hidden"><SignOutButton variant="ghost" size="sm" label="" /></div>
        </header>
        <TopTabs items={nav} />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
