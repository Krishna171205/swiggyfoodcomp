"use client";

import { useMemo, useState } from "react";
import { Search, X, UtensilsCrossed } from "lucide-react";
import type { MenuItemFull } from "@/server/services/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import { MenuItemRow } from "./menu-item-row";

type Section = { id: string; name: string; items: MenuItemFull[] };

/** Client-side menu filtering: search, veg-only, sticky category chips that jump to sections. */
export function OutletMenu({
  items, categories, quantities, favourites, canOrder, signedIn, openItemId,
}: {
  items: MenuItemFull[];
  categories: { id: string; name: string }[];
  quantities: Record<string, number>;
  favourites: string[];
  canOrder: boolean;
  signedIn: boolean;
  openItemId: string | null;
}) {
  const [text, setText] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [bestsellers, setBestsellers] = useState(false);
  const fav = useMemo(() => new Set(favourites), [favourites]);

  const sections = useMemo<Section[]>(() => {
    const needle = text.trim().toLowerCase();
    const keep = (i: MenuItemFull) =>
      (!vegOnly || i.isVeg) &&
      (!bestsellers || i.tags.includes("bestseller")) &&
      (!needle || i.name.toLowerCase().includes(needle) || (i.description ?? "").toLowerCase().includes(needle));
    const known = new Set(categories.map((c) => c.id));
    const out: Section[] = categories.map((c) => ({ id: c.id, name: c.name, items: items.filter((i) => i.categoryId === c.id && keep(i)) }));
    const rest = items.filter((i) => (!i.categoryId || !known.has(i.categoryId)) && keep(i));
    if (rest.length) out.push({ id: "other", name: "More items", items: rest });
    return out.filter((s) => s.items.length > 0);
  }, [items, categories, text, vegOnly, bestsellers]);

  const shown = sections.reduce((n, s) => n + s.items.length, 0);

  return (
    <section aria-label="Menu" className="min-w-0">
      <div className="sticky top-16 z-20 -mx-4 border-b border-sand bg-cream/95 px-4 pb-3 pt-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-56">
            <span className="sr-only">Search this menu</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search this menu"
              className="h-10 w-full rounded-xl border border-sand-dark bg-white pl-9 pr-9 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            />
            {text ? (
              <button type="button" onClick={() => setText("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-400 hover:text-ink-700" aria-label="Clear search">
                <X className="size-4" />
              </button>
            ) : null}
          </label>
          <Chip active={vegOnly} onClick={() => setVegOnly((v) => !v)}>
            <span className="grid size-3.5 place-items-center rounded-[3px] border border-veg"><span className="size-1.5 rounded-full bg-veg" /></span> Veg only
          </Chip>
          <Chip active={bestsellers} onClick={() => setBestsellers((v) => !v)}>Bestsellers</Chip>
        </div>
        {sections.length > 1 ? (
          <nav aria-label="Menu categories" className="scrollbar-none -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
            {sections.map((s) => (
              <a
                key={s.id}
                href={`#cat-${s.id}`}
                className="shrink-0 whitespace-nowrap rounded-full border border-sand-dark bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 hover:border-brand-300 hover:text-brand-700"
              >
                {s.name} <span className="text-ink-400">{s.items.length}</span>
              </a>
            ))}
          </nav>
        ) : null}
      </div>

      {shown === 0 ? (
        <EmptyState
          className="mt-6"
          icon={<UtensilsCrossed />}
          title="Nothing matches"
          body="Try a different word or turn off a filter."
          action={
            <button type="button" className="text-sm font-semibold text-brand-600" onClick={() => { setText(""); setVegOnly(false); setBestsellers(false); }}>
              Clear filters
            </button>
          }
        />
      ) : (
        sections.map((s) => (
          <div key={s.id} id={`cat-${s.id}`} className="scroll-mt-40 pt-6">
            <h2 className="font-display text-lg font-semibold text-ink-900">
              {s.name} <span className="text-sm font-normal text-ink-400">({s.items.length})</span>
            </h2>
            <div>
              {s.items.map((i) => (
                <MenuItemRow key={i.id} item={i} qty={quantities[i.id] ?? 0} canOrder={canOrder} favourite={fav.has(i.id)} signedIn={signedIn} initiallyOpen={openItemId === i.id} />
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition",
        active ? "border-brand-500 bg-brand-50 text-brand-700" : "border-sand-dark bg-white text-ink-700 hover:border-ink-300",
      )}
    >
      {children}
    </button>
  );
}
