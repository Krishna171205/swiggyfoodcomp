"use client";

import { Minus, Plus, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export function QtyStepper({ value, onChange, min = 0, max = 20, pending, size = "md", className }: { value: number; onChange: (v: number) => void; min?: number; max?: number; pending?: boolean; size?: "sm" | "md"; className?: string }) {
  const h = size === "sm" ? "h-8" : "h-10";
  return (
    <div className={cn("inline-flex items-center overflow-hidden rounded-xl border border-brand-200 bg-white font-bold text-brand-600 shadow-sm", h, className)}>
      <button type="button" aria-label="Decrease" disabled={pending || value <= min} onClick={() => onChange(value - 1)} className={cn("grid h-full place-items-center hover:bg-brand-50 disabled:opacity-40", size === "sm" ? "w-8" : "w-10")}>
        <Minus className="size-4" />
      </button>
      <span className="min-w-6 text-center text-sm tabular" aria-live="polite">
        {pending ? <Loader2 className="mx-auto size-4 animate-spin" /> : value}
      </span>
      <button type="button" aria-label="Increase" disabled={pending || value >= max} onClick={() => onChange(value + 1)} className={cn("grid h-full place-items-center hover:bg-brand-50 disabled:opacity-40", size === "sm" ? "w-8" : "w-10")}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}
