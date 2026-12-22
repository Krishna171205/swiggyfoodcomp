"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, ClipboardList, UtensilsCrossed, CalendarClock, BarChart3, Settings, Users, Store, Building2, Bike, BadgePercent, ScrollText, ReceiptText, History, UserRound, MapPinned,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { NavPending } from "@/components/shared/nav-pending";

const ICONS = {
  overview: LayoutDashboard, orders: ClipboardList, menu: UtensilsCrossed, slots: CalendarClock, analytics: BarChart3, settings: Settings, users: Users, merchants: Store,
  outlets: Building2, campuses: MapPinned, deliveries: Bike, promotions: BadgePercent, audit: ScrollText, assignments: ReceiptText, history: History, profile: UserRound,
} as const;

export type NavIcon = keyof typeof ICONS;
export interface NavItem { href: string; label: string; icon: NavIcon; badge?: number; exact?: boolean }

function isActive(path: string, item: NavItem) {
  return item.exact ? path === item.href : path === item.href || path.startsWith(item.href + "/");
}

/** Vertical nav for the dark desktop sidebar. */
export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="space-y-0.5">
      {items.map((it) => {
        const Icon = ICONS[it.icon];
        const active = isActive(path, it);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              active ? "bg-white text-ink-900 shadow-sm" : "text-white/70 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon className={cn("size-4.5", active ? "text-brand-600" : "")} />
            <span className="flex-1">{it.label}</span>
            <NavPending />
            {it.badge ? <span className="min-w-5 rounded-full bg-brand-500 px-1.5 text-center text-[11px] font-bold text-white tabular">{it.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Horizontal, scrollable tab bar for small screens. */
export function TopTabs({ items, className }: { items: NavItem[]; className?: string }) {
  const path = usePathname();
  return (
    <nav className={cn("scrollbar-none flex gap-1 overflow-x-auto border-b border-sand-dark/60 bg-white px-3 py-2 lg:hidden", className)}>
      {items.map((it) => {
        const Icon = ICONS[it.icon];
        const active = isActive(path, it);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn("relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors", active ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-sand")}
          >
            <Icon className="size-4" />
            {it.label}
            {it.badge ? <span className="rounded-full bg-brand-500 px-1.5 text-[10px] font-bold text-white">{it.badge}</span> : null}
            <NavPending className="absolute right-1 top-1" />
          </Link>
        );
      })}
    </nav>
  );
}

/** Bottom tab bar (delivery partner app on phones). */
export function BottomTabs({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-sand-dark/60 bg-white/95 backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => {
          const Icon = ICONS[it.icon];
          const active = isActive(path, it);
          return (
            <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition-colors active:scale-95", active ? "text-brand-600" : "text-ink-500 hover:text-ink-700")}>
              <NavPending variant="bar" />
              {active ? <span aria-hidden className="absolute left-1/2 top-0 h-[3px] w-8 -translate-x-1/2 rounded-b-full bg-brand-500" /> : null}
              <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
              {it.label}
              {it.badge ? <span className="absolute right-1/4 top-1.5 rounded-full bg-brand-500 px-1 text-[9px] font-bold text-white">{it.badge}</span> : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
