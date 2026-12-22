import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ShowcaseDish } from "@/server/services/catalog";
import type { OrderListItem } from "@/server/services/orders";
import { FoodImage } from "@/components/shared/food-image";
import { ActiveOrderCard } from "@/components/student/active-order-card";
import { HeroSearch } from "./hero-search";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";

/** Photos the hero is composed around; each links to the real dish using it, when one exists. */
export const HERO_IMAGES = ["/images/food/ramen.jpg", "/images/food/hyderabadi-biryani.jpg", "/images/food/margherita.jpg"];

const QUICK_SEARCHES = ["Biryani", "Coffee", "Momos", "Thali", "Pizza"];

export interface HeroStats {
  open: number;
  total: number;
  fastestMinutes: number | null;
  ordersThisWeek: number;
  avgRating: number | null;
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n));

export function HomeHero({
  greetingText,
  campusName,
  signedIn,
  stats,
  dishes,
  suggestions,
  active,
}: {
  greetingText: string;
  campusName: string;
  signedIn: boolean;
  stats: HeroStats;
  dishes: ShowcaseDish[];
  suggestions: string[];
  active: OrderListItem[];
}) {
  const plate = (i: number) => ({ dish: dishes.find((d) => d.imageUrl === HERO_IMAGES[i]) ?? null, src: HERO_IMAGES[i] });
  const orders = active.slice(0, 2).map((o) => <ActiveOrderCard key={o.id} order={o} tone="glass" />);
  return (
    <section className="relative isolate overflow-hidden rounded-[32px] bg-ink-900 text-white shadow-[0_30px_70px_-35px_rgb(23_24_28/0.75)]">
      {/* Atmosphere: warm glow, a softer counter-glow and fine grain. */}
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-48 size-[640px] rounded-full bg-[radial-gradient(closest-side,rgb(255_106_19/0.42),transparent)]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-56 -left-40 size-[520px] rounded-full bg-[radial-gradient(closest-side,rgb(255_180_77/0.13),transparent)]" />
      <div aria-hidden className="bg-grain pointer-events-none absolute inset-0 opacity-[0.08] mix-blend-overlay" />

      {/* Phones and tablets: one plate peeking from the corner. */}
      <div aria-hidden className="pointer-events-none absolute -right-14 -top-14 size-[172px] overflow-hidden rounded-full opacity-95 ring-[10px] ring-white/[0.05] lg:hidden">
        <FoodImage src={HERO_IMAGES[0]} alt="" rounded={false} className="size-full" sizes="300px" priority />
      </div>

      <div className="relative grid grid-cols-1 gap-6 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-x-8 lg:p-12">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-inset ring-white/15">
            <span className="relative flex size-2" aria-hidden>
              {stats.open ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf-500 opacity-60" /> : null}
              <span className={cn("relative inline-flex size-2 rounded-full", stats.open ? "bg-leaf-500" : "bg-white/40")} />
            </span>
            {stats.open ? `${stats.open} of ${stats.total} outlets open · ${campusName}` : `Outlets are closed right now · ${campusName}`}
          </span>
          <p className="mt-5 text-sm font-medium text-white/55">{greetingText}</p>
          <h1 className="mt-1.5 max-w-[11ch] text-balance font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.025em] sm:max-w-[13ch] sm:text-[52px] lg:max-w-[12ch] lg:text-[58px]">
            Order now, collect at <span className="text-gradient-brand">your slot.</span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/65">
            Pick a pickup time and the kitchen times your order to it. Walk in, scan your QR, walk out. No counter queue.
          </p>

          {orders.length ? <div className="mt-6 space-y-3 lg:hidden">{orders}</div> : null}

          <div className="mt-7">
            <HeroSearch suggestions={suggestions} />
          </div>
          <div className="scrollbar-none -mx-6 mt-3 flex items-center gap-2 overflow-x-auto px-6 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            <span className="shrink-0 text-xs font-medium text-white/45">Popular:</span>
            {QUICK_SEARCHES.map((s) => (
              <Link
                key={s}
                href={`/search?q=${encodeURIComponent(s.toLowerCase())}`}
                className="shrink-0 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-inset ring-white/10 transition hover:bg-white/15 hover:text-white"
              >
                {s}
              </Link>
            ))}
          </div>

          <dl className="mt-7 grid max-w-xl grid-cols-3 divide-x divide-white/10 rounded-2xl bg-white/[0.045] ring-1 ring-inset ring-white/10">
            <Stat value={stats.fastestMinutes ? `${stats.fastestMinutes} min` : "—"} label="fastest pickup" />
            <Stat value={stats.avgRating ? `★ ${stats.avgRating.toFixed(1)}` : "—"} label="avg. outlet rating" />
            <Stat value={compact(stats.ordersThisWeek)} label="orders this week" />
          </dl>

          {!signedIn ? (
            <Link href="/login" className="group mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-300 hover:text-brand-200">
              Sign in to order and track pickups <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ) : null}
        </div>

        {/* Desktop: a composition of real dishes, then any live orders. */}
        <div className="hidden flex-col gap-6 lg:flex">
          <div className="relative min-h-[380px] flex-1">
            <Plate {...plate(0)} className="right-2 top-4 animate-float" size="size-[280px]" labelClass="-bottom-3 right-8" />
            <Plate {...plate(1)} className="bottom-2 left-2 animate-float-slow" size="size-[168px]" labelClass="-bottom-3 left-1/2 -translate-x-1/2" />
            <Plate {...plate(2)} className="left-12 top-0 animate-float-slow" size="size-[112px]" />
          </div>
          {orders.length ? <div className="space-y-3">{orders}</div> : null}
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse px-3 py-3 sm:px-4">
      <dt className="text-[11px] leading-tight text-white/50">{label}</dt>
      <dd className="font-display text-lg font-semibold tabular sm:text-xl">{value}</dd>
    </div>
  );
}

function Plate({ dish, src, className, size, labelClass }: { dish: ShowcaseDish | null; src: string; className?: string; size: string; labelClass?: string }) {
  const body = (
    <>
      <span className="block rounded-full bg-white/[0.06] p-2 shadow-[0_34px_60px_-24px_rgb(0_0_0/0.85)] ring-1 ring-inset ring-white/10 transition-transform duration-500 group-hover:scale-[1.03]">
        <span className={cn("block overflow-hidden rounded-full", size)}>
          <FoodImage src={src} alt="" rounded={false} className="size-full" sizes="300px" priority />
        </span>
      </span>
      {dish && labelClass ? (
        <span className={cn("absolute whitespace-nowrap rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-ink-900 shadow-lift backdrop-blur", labelClass)}>
          {dish.name} <span className="text-brand-600">· {inr(dish.price)}</span>
        </span>
      ) : null}
    </>
  );
  return dish ? (
    <Link href={`/outlets/${dish.outletSlug}?item=${dish.id}`} aria-label={`${dish.name}, ${inr(dish.price)} at ${dish.outletName}`} className={cn("group absolute", className)}>
      {body}
    </Link>
  ) : (
    <span aria-hidden className={cn("absolute", className)}>
      {body}
    </span>
  );
}
