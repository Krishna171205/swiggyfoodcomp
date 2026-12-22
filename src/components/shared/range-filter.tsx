import Link from "next/link";
import { Download } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const RANGES = [1, 7, 30, 90] as const;
export const parseDays = (v?: string) => (RANGES as readonly number[]).includes(Number(v)) ? Number(v) : 7;
const label = (d: number) => (d === 1 ? "Today" : `${d} days`);

/** Date-range chips plus optional CSV export, one row above the charts. */
export function RangeFilter({ days, basePath, extra = {}, exportHref }: { days: number; basePath: string; extra?: Record<string, string>; exportHref?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-xl border border-sand-dark bg-white p-0.5" role="group" aria-label="Date range">
        {RANGES.map((d) => (
          <Link
            key={d}
            href={`${basePath}?${new URLSearchParams({ ...extra, days: String(d) })}`}
            scroll={false}
            aria-current={d === days ? "true" : undefined}
            className={cn("rounded-[10px] px-3 py-1.5 text-sm font-semibold", d === days ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-sand")}
          >
            {label(d)}
          </Link>
        ))}
      </div>
      {exportHref ? (
        <a href={exportHref} className={buttonClass("outline", "sm")} download>
          <Download className="size-4" /> Export CSV
        </a>
      ) : null}
    </div>
  );
}
