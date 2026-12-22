import type { Metadata } from "next";
import Link from "next/link";
import { deliveryRequest } from "@/server/delivery-context";
import { ConceptBanner } from "@/components/shared/concept-banner";
import { Logo } from "@/components/shared/logo";
import { BottomTabs, TopTabs, type NavItem } from "@/components/shared/dash-nav";
import { NotificationBell } from "@/components/shared/notification-bell";
import { OnlineToggle } from "@/components/delivery/online-toggle";

export const metadata: Metadata = { title: { template: "%s · Delivery · Grabbit Campus", default: "Delivery" } };

export default async function DeliveryLayout({ children }: { children: React.ReactNode }) {
  const { partner, unread, offers, current } = await deliveryRequest();
  const nav: NavItem[] = [
    { href: "/delivery", label: "Home", icon: "overview", exact: true },
    { href: "/delivery/assignments", label: "Jobs", icon: "assignments", badge: offers + current || undefined },
    { href: "/delivery/history", label: "History", icon: "history" },
    { href: "/delivery/profile", label: "Profile", icon: "profile" },
  ];
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <ConceptBanner />
      <header className="sticky top-0 z-30 border-b border-sand-dark/60 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-3 px-4">
          <Link href="/delivery" className="shrink-0"><Logo compact /></Link>
          <span className="rounded-full bg-ink-900 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">Partner</span>
          <div className="flex-1" />
          {partner && partner.status === "active" ? <OnlineToggle online={partner.is_online} busy={current > 0} compact /> : null}
          <NotificationBell unread={unread} />
        </div>
        <div className="hidden md:block"><div className="mx-auto max-w-3xl"><TopTabs items={nav} className="border-b-0 bg-transparent px-4 lg:flex" /></div></div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-5 md:pb-12">
        {partner ? children : (
          <div className="rounded-[var(--radius-card)] border border-dashed border-sand-dark bg-white p-8 text-center">
            <h1 className="font-display text-xl font-semibold">Partner profile not set up</h1>
            <p className="mt-1 text-sm text-ink-500">Ask the campus admin to finish setting up your delivery partner account.</p>
          </div>
        )}
      </main>
      <BottomTabs items={nav} />
    </div>
  );
}
