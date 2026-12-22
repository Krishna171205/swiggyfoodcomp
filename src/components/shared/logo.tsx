import { cn } from "@/lib/cn";

/** Grabbit Campus mark: a takeaway cup in a rounded tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden>
      <rect width="40" height="40" rx="12" fill="#FF6A13" />
      <path d="M12.5 15.5h15l-1.6 15.1a2 2 0 0 1-2 1.8h-7.8a2 2 0 0 1-2-1.8L12.5 15.5Z" fill="#fff" />
      <path d="M11 12.6c0-.9.7-1.6 1.6-1.6h14.8c.9 0 1.6.7 1.6 1.6v1.4c0 .5-.4.9-.9.9H11.9a.9.9 0 0 1-.9-.9v-1.4Z" fill="#fff" />
      <path d="M21.5 11V8.2c0-.7.5-1.2 1.2-1.2h2.8" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M14.6 21.2h10.8" stroke="#FF6A13" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, compact, tone = "dark" }: { className?: string; compact?: boolean; tone?: "dark" | "light" }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {compact ? null : (
        <span className="leading-none">
          <span className={cn("block font-display text-[19px] font-semibold tracking-tight", tone === "dark" ? "text-ink-900" : "text-white")}>
            grabbit<span className="text-brand-500">.</span>campus
          </span>
          <span className={cn("mt-1 block whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.12em]", tone === "dark" ? "text-ink-400" : "text-white/55")}>Concept prototype</span>
        </span>
      )}
    </span>
  );
}
