import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { listItems, listOutlets } from "@/server/services/catalog";
import { cartQuantities } from "@/server/services/cart";
import { SearchFilters } from "@/components/student/search-filters";
import { ItemTile } from "@/components/student/item-tile";
import { OutletCard } from "@/components/student/outlet-card";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/card";
import { FOOD_CATEGORY_IDS, foodCategoryLabel, TAG_LABEL } from "@/lib/constants";
import { swiggyStatus } from "@/server/integrations/swiggy";
import { SwiggyRestaurantResults } from "@/components/swiggy/swiggy-sections";
import { PoweredBySwiggy, SwiggyGridSkeleton, connectHref } from "@/components/swiggy/swiggy-ui";

export const metadata: Metadata = { title: "Search" };

type SP = { q?: string; category?: string; veg?: string; maxPrice?: string; maxPrep?: string; minRating?: string; offers?: string; available?: string; sort?: string; tag?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await studentContext();
  if (!ctx.campus) return null;
  const num = (v?: string) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : undefined);
  const category = sp.category && (FOOD_CATEGORY_IDS as readonly string[]).includes(sp.category) ? sp.category : undefined;
  const sort = (["popularity", "price_asc", "prep", "rating"] as const).find((s) => s === sp.sort) ?? "popularity";
  const text = sp.q?.trim().slice(0, 60) || undefined;
  const [items, outlets, qty, swiggy] = await Promise.all([
    listItems(ctx.db, ctx.campus.id, {
      text, category, veg: sp.veg === "1", maxPrice: num(sp.maxPrice), maxPrep: num(sp.maxPrep), minRating: num(sp.minRating),
      offersOnly: sp.offers === "1", availableOnly: sp.available === "1", tag: sp.tag && sp.tag in TAG_LABEL ? sp.tag : undefined, sort, limit: 60,
    }),
    text ? listOutlets(ctx.db, ctx.campus.id) : Promise.resolve([]),
    ctx.student ? cartQuantities(ctx.db, ctx.student.id) : Promise.resolve({} as Record<string, number>),
    swiggyStatus(ctx.student?.id ?? null),
  ]);
  const needle = text?.toLowerCase();
  const matchedOutlets = needle ? outlets.filter((o) => o.name.toLowerCase().includes(needle) || o.cuisines.some((c) => c.toLowerCase().includes(needle))) : [];
  const heading = text ? `Results for “${text}”` : category ? foodCategoryLabel(category) : sp.tag ? (TAG_LABEL[sp.tag] ?? "Dishes") : "Search dishes & outlets";

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">{heading}</h1>
      <Suspense>
        <SearchFilters />
      </Suspense>
      {matchedOutlets.length ? (
        <section>
          <SectionHeading title="Outlets" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {matchedOutlets.map((o, i) => (
              <OutletCard key={o.id} outlet={o} priority={i < 3} />
            ))}
          </div>
        </section>
      ) : null}
      <section>
        <SectionHeading title="Dishes" subtitle={`${items.length} match${items.length === 1 ? "" : "es"}`} />
        {items.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((i, n) => (
              <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} priority={!matchedOutlets.length && n < 5} />
            ))}
          </div>
        ) : (
          <EmptyState icon={<SearchX />} title="Nothing matches yet" body="Try a different dish, loosen a filter, or browse all outlets." />
        )}
      </section>

      {text && ctx.student && swiggy.enabled ? (
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Beyond campus</h2>
              <p className="text-sm text-ink-500">Swiggy restaurants delivering to {ctx.campus.short_name} for “{text}”</p>
            </div>
            <PoweredBySwiggy />
          </div>
          {swiggy.connected ? (
            <Suspense key={text} fallback={<SwiggyGridSkeleton count={3} />}>
              <SwiggyRestaurantResults userId={ctx.student.id} campusCode={ctx.campus.code} query={text} limit={3} back="/search" moreHref={`/swiggy?q=${encodeURIComponent(text)}`} />
            </Suspense>
          ) : (
            <p className="rounded-2xl bg-white px-4 py-3 text-sm text-ink-600 ring-1 ring-sand-dark/60">
              <a href={connectHref("/search")} className="font-semibold text-brand-600 hover:text-brand-700">Connect Swiggy</a> to also see restaurants near campus for this search. Optional and read-only.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
