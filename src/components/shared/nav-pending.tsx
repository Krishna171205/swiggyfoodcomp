"use client";

import { useLinkStatus } from "next/link";
import { cn } from "@/lib/cn";

/**
 * Tap feedback for navigation links: a fixed-size element that only changes
 * opacity, so it never shifts layout. Must render inside a <Link>.
 *  - "bar": a short brand bar pinned to the top edge (bottom tab bars)
 *  - "dot": a pulsing dot at the end of a row (sidebar, top tabs)
 */
export function NavPending({ variant = "dot", className }: { variant?: "bar" | "dot"; className?: string }) {
  const { pending } = useLinkStatus();
  if (variant === "bar") {
    return (
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-1/2 top-0 h-[3px] w-8 -translate-x-1/2 rounded-b-full bg-brand-500 transition-opacity duration-150",
          pending ? "animate-pulse-soft opacity-100" : "opacity-0",
          className,
        )}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn("size-1.5 shrink-0 rounded-full bg-brand-400 transition-opacity duration-150", pending ? "animate-pulse-soft opacity-100" : "opacity-0", className)}
    />
  );
}
