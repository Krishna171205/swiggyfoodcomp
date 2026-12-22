"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition, useState } from "react";
import { Search, SlidersHorizontal, X, Loader2 } from "lucide-react";
import { FOOD_CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/cn";

const SORTS = [
  { v: "popularity", l: "Popular" },
  { v: "price_asc", l: "Price: low to high" },
  { v: "prep", l: "Fastest prep" },
  { v: "rating", l: "Top rated" },
];

export function SearchFilters() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [text, setText] = useState(sp.get("q") ?? "");

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    start(() => router.replace(`${path}?${next.toString()}`, { scroll: false }));
  };
  const toggle = (k: string, v = "1") => set({ [k]: sp.get(k) === v ? null : v });
  const chip = (on: boolean) => cn("inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-semibold transition", on ? "border-ink-900 bg-ink-900 text-white" : "border-sand-dark bg-white text-ink-700 hover:border-ink-300");
  const active = ["veg", "maxPrice", "maxPrep", "minRating", "offers", "available", "category", "tag"].some((k) => sp.get(k));

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: text.trim() || null });
        }}
        className="flex items-center gap-2 rounded-2xl border border-sand-dark bg-white p-1.5 pl-4 shadow-card focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-100"
      >
        {pending ? <Loader2 className="size-5 shrink-0 animate-spin text-brand-500" /> : <Search className="size-5 shrink-0 text-ink-400" />}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Dishes, outlets, cuisines…" className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-ink-400" aria-label="Search" autoFocus={!sp.get("category")} />
        {text ? (
          <button type="button" onClick={() => { setText(""); set({ q: null }); }} className="grid size-8 place-items-center rounded-lg text-ink-400 hover:bg-ink-100" aria-label="Clear search">
            <X className="size-4" />
          </button>
        ) : null}
        <button className="h-10 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white">Search</button>
      </form>

      <div className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <SlidersHorizontal className="size-4 shrink-0 text-ink-400" aria-hidden />
        <button type="button" className={chip(sp.get("veg") === "1")} onClick={() => toggle("veg")}>
          <span className="size-2 rounded-full bg-veg" /> Veg only
        </button>
        <button type="button" className={chip(sp.get("available") === "1")} onClick={() => toggle("available")}>Available now</button>
        <button type="button" className={chip(sp.get("offers") === "1")} onClick={() => toggle("offers")}>Has offers</button>
        <button type="button" className={chip(sp.get("maxPrep") === "10")} onClick={() => toggle("maxPrep", "10")}>≤ 10 min prep</button>
        <button type="button" className={chip(sp.get("minRating") === "4.5")} onClick={() => toggle("minRating", "4.5")}>Rated 4.5+</button>
        <select value={sp.get("maxPrice") ?? ""} onChange={(e) => set({ maxPrice: e.target.value || null })} className={cn(chip(Boolean(sp.get("maxPrice"))), "appearance-none pr-3")} aria-label="Maximum price">
          <option value="">Any price</option>
          <option value="100">Under ₹100</option>
          <option value="150">Under ₹150</option>
          <option value="200">Under ₹200</option>
          <option value="300">Under ₹300</option>
        </select>
        <select value={sp.get("category") ?? ""} onChange={(e) => set({ category: e.target.value || null })} className={cn(chip(Boolean(sp.get("category"))), "appearance-none pr-3")} aria-label="Category">
          <option value="">All categories</option>
          {FOOD_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select value={sp.get("sort") ?? "popularity"} onChange={(e) => set({ sort: e.target.value === "popularity" ? null : e.target.value })} className={cn(chip(false), "appearance-none pr-3")} aria-label="Sort">
          {SORTS.map((s) => (
            <option key={s.v} value={s.v}>
              Sort: {s.l}
            </option>
          ))}
        </select>
        {active ? (
          <button type="button" onClick={() => set({ veg: null, maxPrice: null, maxPrep: null, minRating: null, offers: null, available: null, category: null, tag: null })} className="shrink-0 text-sm font-semibold text-brand-600 hover:underline">
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}
