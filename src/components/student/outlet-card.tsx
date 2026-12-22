import Link from "next/link";
import { Star, Clock, BadgePercent, Bike } from "lucide-react";
import type { OutletCard as Outlet } from "@/server/services/catalog";
import { FoodImage } from "@/components/shared/food-image";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";

export function OutletCard({ outlet, className, priority }: { outlet: Outlet; className?: string; priority?: boolean }) {
  const closed = !outlet.open.acceptingNow;
  const tone = outlet.open.tone;
  return (
    <Link
      href={`/outlets/${outlet.slug}`}
      className={cn(
        "group block overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.99]",
        className,
      )}
    >
      <div className="relative overflow-hidden">
        <FoodImage
          src={outlet.bannerUrl}
          alt={outlet.name}
          rounded={false}
          className={cn("aspect-[16/9] transition-transform duration-500 group-hover:scale-[1.03]", closed && "grayscale-[0.7]")}
          sizes="(max-width: 640px) 90vw, 360px"
          priority={priority}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/80 via-ink-900/10 to-transparent" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {outlet.offer ? (
            <span className="inline-flex min-w-0 items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[11px] font-bold text-brand-700 shadow-sm">
              <BadgePercent className="size-3.5 shrink-0" /> <span className="truncate">{outlet.offer}</span>
            </span>
          ) : (
            <span />
          )}
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-bold shadow-sm backdrop-blur",
              tone === "open" ? "bg-white/95 text-leaf-700" : tone === "paused" ? "bg-amber-50/95 text-amber-800" : "bg-ink-900/80 text-white",
            )}
          >
            <span className={cn("size-1.5 rounded-full", tone === "open" ? "bg-leaf-500" : tone === "paused" ? "bg-amber-500" : "bg-white/60")} aria-hidden />
            {outlet.open.label}
          </span>
        </div>
        <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-semibold leading-tight">{outlet.name}</h3>
            <p className="truncate text-xs text-white/80">{outlet.cuisines.join(" · ")}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-leaf-600 px-1.5 py-0.5 text-xs font-bold" aria-label={`Rated ${outlet.rating.toFixed(1)} out of 5`}>
            {outlet.rating.toFixed(1)} <Star className="size-3 fill-current" aria-hidden />
          </span>
        </div>
      </div>
      <div className="flex items-center gap-x-2 overflow-hidden whitespace-nowrap px-3.5 py-3 text-xs text-ink-600">
        <span className="inline-flex items-center gap-1 font-semibold text-ink-800">
          <Clock className="size-3.5 text-ink-400" aria-hidden /> {outlet.prepMinutes} min prep
        </span>
        <span className="text-ink-300" aria-hidden>•</span>
        <span>from {inr(outlet.minPrice)}</span>
        {outlet.supportsDelivery ? (
          <>
            <span className="text-ink-300" aria-hidden>•</span>
            <span className="inline-flex items-center gap-1">
              <Bike className="size-3.5 text-ink-400" aria-hidden /> Delivers on campus
            </span>
          </>
        ) : (
          <>
            <span className="text-ink-300" aria-hidden>•</span>
            <span>Pickup only</span>
          </>
        )}
      </div>
    </Link>
  );
}
