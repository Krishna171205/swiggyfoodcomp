import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info" | "dark";

const TONE: Record<Tone, string> = {
  neutral: "bg-ink-100 text-ink-700",
  brand: "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100",
  success: "bg-leaf-50 text-leaf-700 ring-1 ring-inset ring-leaf-100",
  warning: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-100",
  danger: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-100",
  info: "bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-100",
  dark: "bg-ink-900 text-white",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-5", TONE[tone], className)}>
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  );
}
