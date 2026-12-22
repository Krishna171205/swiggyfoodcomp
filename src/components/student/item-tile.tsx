"use client";

import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { Clock, Star, Plus } from "lucide-react";
import type { ItemCard } from "@/server/services/catalog";
import { FoodImage } from "@/components/shared/food-image";
import { VegMark } from "@/components/shared/veg-mark";
import { TAG_LABEL } from "@/lib/constants";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { adjustItemAction } from "@/app/actions/student";
import { useAddToCart } from "./use-add-to-cart";
import { QtyStepper } from "./qty-stepper";

/** Vertical food card for carousels and search results. */
export function ItemTile({ item, qty = 0, className, showOutlet = true, priority }: { item: ItemCard; qty?: number; className?: string; showOutlet?: boolean; priority?: boolean }) {
  const { add, pending, dialog } = useAddToCart();
  const [stepping, start] = useTransition();
  const unavailable = !item.available || !item.outletOpen;
  const tag = item.tags.find((t) => t !== "fast" && t !== "budget");
  return (
    <div className={cn("group flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card", className)}>
      <Link href={`/outlets/${item.outletSlug}?item=${item.id}`} className="relative block">
        <FoodImage src={item.imageUrl} alt={item.name} rounded={false} className={cn("aspect-[4/3]", unavailable && "grayscale")} sizes="(max-width: 640px) 60vw, 240px" priority={priority} />
        {tag ? <span className="absolute left-2 top-2 rounded-md bg-ink-900/85 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">{TAG_LABEL[tag] ?? tag}</span> : null}
        {unavailable ? <span className="absolute inset-x-0 bottom-0 bg-ink-900/70 py-1 text-center text-[11px] font-semibold text-white">{item.available ? "Outlet closed" : "Sold out"}</span> : null}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-start gap-1.5">
          <VegMark veg={item.isVeg} className="mt-0.5" />
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900">{item.name}</h3>
        </div>
        {showOutlet ? <p className="mt-0.5 truncate pl-5 text-xs text-ink-500">{item.outletName}</p> : null}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <div>
            <div className="text-sm font-bold text-ink-900">{inr(item.price)}</div>
            <div className="flex items-center gap-2 text-[11px] text-ink-500">
              <span className="inline-flex items-center gap-0.5">
                <Clock className="size-3" /> {item.prepMinutes}m
              </span>
              {item.rating ? (
                <span className="inline-flex items-center gap-0.5">
                  <Star className="size-3 fill-amber-400 text-amber-400" /> {item.rating.toFixed(1)}
                </span>
              ) : null}
            </div>
          </div>
          {unavailable ? null : item.hasOptions ? (
            <Link href={`/outlets/${item.outletSlug}?item=${item.id}`} className="inline-flex h-9 items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 text-sm font-bold text-brand-600 hover:bg-brand-100">
              <Plus className="size-4" /> Add
            </Link>
          ) : qty > 0 ? (
            <QtyStepper size="sm" value={qty} pending={stepping} onChange={(v) => start(async () => { const r = await adjustItemAction(item.id, v - qty); if (!r.ok) toast.error(r.error); })} />
          ) : (
            <button type="button" disabled={pending} onClick={() => add({ menuItemId: item.id, quantity: 1 })} className="inline-flex h-9 items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 text-sm font-bold text-brand-600 hover:bg-brand-100 disabled:opacity-50">
              <Plus className="size-4" /> Add
            </button>
          )}
        </div>
      </div>
      {dialog}
    </div>
  );
}
