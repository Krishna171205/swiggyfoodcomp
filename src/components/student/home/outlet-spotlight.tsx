import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import type { ItemCard, OutletCard as OutletData } from "@/server/services/catalog";
import { FoodImage } from "@/components/shared/food-image";
import { SectionHeader } from "./section-header";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";

/** "Campus favourite": the most-ordered open outlet this week, with its most-loved dishes. */
export function OutletSpotlight({ outlet, dishes }: { outlet: OutletData; dishes: ItemCard[] }) {
  const tone = outlet.open.tone;
  return (
    <section className="reveal">
      <SectionHeader eyebrow="Campus favourite" title="Most ordered this week" />
      <div className="grid grid-cols-1 overflow-hidden rounded-[28px] border border-sand-dark/60 bg-white shadow-card lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Link href={`/outlets/${outlet.slug}`} tabIndex={-1} aria-hidden className="group relative block aspect-[16/10] overflow-hidden lg:aspect-auto lg:min-h-[380px]">
          <FoodImage src={outlet.bannerUrl} alt="" rounded={false} className="absolute inset-0 size-full transition duration-700 group-hover:scale-[1.03]" sizes="(max-width: 1024px) 100vw, 640px" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-900/75 via-ink-900/10 to-transparent" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink-900 shadow-sm backdrop-blur">
            <Trophy className="size-3.5 text-amber-500" /> #1 on campus this week
          </span>
          {outlet.orders7d > 0 ? <span className="absolute bottom-4 left-4 text-sm font-semibold text-white">{outlet.orders7d} orders in the last 7 days</span> : null}
        </Link>
        <div className="flex flex-col p-6 sm:p-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-400">{outlet.cuisines.slice(0, 3).join(" · ")}</p>
          <h3 className="mt-2 font-display text-[28px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[32px]">{outlet.name}</h3>
          {outlet.tagline ? <p className="mt-1.5 text-[15px] text-ink-500">{outlet.tagline}</p> : null}
          <dl className="mt-5 grid grid-cols-3 divide-x divide-sand-dark/70 rounded-2xl bg-cream ring-1 ring-inset ring-sand-dark/60">
            <Fact label="rating" value={outlet.rating ? `★ ${outlet.rating.toFixed(1)}` : "New"} />
            <Fact label="avg. prep" value={`${outlet.prepMinutes} min`} />
            <Fact label="pickup at" value={outlet.locationName ?? "Campus"} />
          </dl>
          {dishes.length ? (
            <div className="mt-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-400">Most loved</p>
              <ul className="mt-3 space-y-2.5">
                {dishes.map((d) => (
                  <li key={d.id}>
                    <Link href={`/outlets/${d.outletSlug}?item=${d.id}`} className="group flex items-center gap-3 rounded-xl p-1 -m-1 transition hover:bg-cream">
                      <FoodImage src={d.imageUrl} alt="" className="size-12 shrink-0 rounded-xl" sizes="48px" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink-900 group-hover:text-brand-600">{d.name}</span>
                        <span className="text-xs text-ink-500">{inr(d.price)} · ready in {d.prepMinutes} min</span>
                      </span>
                      <ArrowRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-auto flex flex-wrap items-center gap-3 pt-7">
            <Link href={`/outlets/${outlet.slug}`} className="group inline-flex h-11 items-center gap-2 rounded-xl bg-ink-900 px-5 text-sm font-semibold text-white transition hover:bg-ink-800">
              View menu <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
            <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", tone === "open" ? "text-leaf-700" : tone === "paused" ? "text-amber-700" : "text-ink-500")}>
              <span className={cn("size-1.5 rounded-full", tone === "open" ? "bg-leaf-500" : tone === "paused" ? "bg-amber-500" : "bg-ink-300")} aria-hidden />
              {outlet.open.label}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse px-3 py-3">
      <dt className="text-[11px] text-ink-500">{label}</dt>
      <dd className="truncate font-display text-base font-semibold text-ink-900">{value}</dd>
    </div>
  );
}
