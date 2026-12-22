import Link from "next/link";
import { cn } from "@/lib/cn";

/** URL-driven tabs (server rendered, shareable, back-button friendly). */
export function LinkTabs({ tabs, active, className }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string; className?: string }) {
  return (
    <nav className={cn("scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1", className)} aria-label="Tabs">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors",
              on ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-white hover:text-ink-900",
            )}
          >
            {t.label}
            {t.count !== undefined ? (
              <span className={cn("rounded-full px-1.5 text-[11px] tabular leading-5", on ? "bg-white/20" : "bg-ink-100 text-ink-600")}>{t.count}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
