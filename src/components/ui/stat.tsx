import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Stat({ label, value, hint, icon, tone = "neutral", className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "neutral" | "brand" | "success" | "warning" | "danger"; className?: string }) {
  const toneCls = { neutral: "bg-ink-100 text-ink-700", brand: "bg-brand-50 text-brand-600", success: "bg-leaf-50 text-leaf-600", warning: "bg-amber-50 text-amber-700", danger: "bg-red-50 text-red-600" }[tone];
  return (
    <div className={cn("rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[12px] font-semibold uppercase tracking-wider text-ink-500">{label}</div>
        {icon ? <div className={cn("grid size-8 place-items-center rounded-xl [&_svg]:size-4", toneCls)}>{icon}</div> : null}
      </div>
      <div className="mt-2 font-display text-2xl font-semibold tabular text-ink-900">{value}</div>
      {hint ? <div className="mt-1 text-xs text-ink-500">{hint}</div> : null}
    </div>
  );
}
