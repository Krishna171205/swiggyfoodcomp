import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Horizontal snap scroller that becomes a grid on wide screens when `gridOnDesktop`. */
export function Carousel({ children, className, itemClass = "w-44 sm:w-52" }: { children: ReactNode[]; className?: string; itemClass?: string }) {
  return (
    <div className={cn("scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6", className)}>
      {children.map((c, i) => (
        <div key={i} className={cn("shrink-0 snap-start", itemClass)}>
          {c}
        </div>
      ))}
    </div>
  );
}
