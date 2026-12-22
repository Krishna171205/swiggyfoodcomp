import type { Metadata } from "next";
import Link from "next/link";
import { Store } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { listOutlets } from "@/server/services/catalog";
import { OutletCard } from "@/components/student/outlet-card";
import { EmptyState } from "@/components/ui/empty-state";
import { FoodImage } from "@/components/shared/food-image";
import { FOOD_CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Explore outlets" };

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ open?: string; delivery?: string; cuisine?: string }> }) {
  const sp = await searchParams;
  const ctx = await studentContext();
  if (!ctx.campus) return null;
  const all = await listOutlets(ctx.db, ctx.campus.id);
  const cuisines = [...new Set(all.flatMap((o) => o.cuisines))].sort();
  const outlets = all
    .filter((o) => (sp.open === "1" ? o.open.acceptingNow : true))
    .filter((o) => (sp.delivery === "1" ? o.supportsDelivery : true))
    .filter((o) => (sp.cuisine ? o.cuisines.includes(sp.cuisine) : true))
    .sort((a, b) => Number(b.open.acceptingNow) - Number(a.open.acceptingNow) || b.rating - a.rating);
  const href = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/explore${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) => cn("inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold transition", on ? "border-ink-900 bg-ink-900 text-white" : "border-sand-dark bg-white text-ink-700 hover:border-ink-300");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Explore {ctx.campus.short_name}</h1>
        <p className="text-sm text-ink-500">Every outlet taking orders on campus, with live open status and prep times.</p>
      </div>
      <div className="grid grid-cols-5 gap-3 sm:grid-cols-10">
        {FOOD_CATEGORIES.map((c) => (
          <Link key={c.id} href={`/search?category=${c.id}`} className="group flex flex-col items-center gap-1 text-center">
            <FoodImage src={c.image} alt="" className="aspect-square w-full max-w-16 rounded-2xl" sizes="64px" />
            <span className="text-[11px] font-semibold text-ink-700">{c.label}</span>
          </Link>
        ))}
      </div>
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href={href({ open: sp.open === "1" ? null : "1" })} className={chip(sp.open === "1")} scroll={false}>
          Open now
        </Link>
        <Link href={href({ delivery: sp.delivery === "1" ? null : "1" })} className={chip(sp.delivery === "1")} scroll={false}>
          Delivers to hostels
        </Link>
        {cuisines.map((c) => (
          <Link key={c} href={href({ cuisine: sp.cuisine === c ? null : c })} className={chip(sp.cuisine === c)} scroll={false}>
            {c}
          </Link>
        ))}
      </div>
      {outlets.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {outlets.map((o, i) => (
            <OutletCard key={o.id} outlet={o} priority={i < 3} />
          ))}
        </div>
      ) : (
        <EmptyState icon={<Store />} title="No outlets match" body="Try removing a filter." action={<Link href="/explore" className="font-semibold text-brand-600">Clear filters</Link>} />
      )}
    </div>
  );
}
