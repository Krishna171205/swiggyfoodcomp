"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Clock, Star, Heart } from "lucide-react";
import type { MenuItemFull } from "@/server/services/catalog";
import { FoodImage } from "@/components/shared/food-image";
import { VegMark } from "@/components/shared/veg-mark";
import { TAG_LABEL } from "@/lib/constants";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { adjustItemAction, toggleFavouriteItemAction } from "@/app/actions/student";
import { ItemCustomizer } from "./item-customizer";
import { useAddToCart } from "./use-add-to-cart";
import { QtyStepper } from "./qty-stepper";

export function MenuItemRow({ item, qty, canOrder, initiallyOpen, favourite, signedIn }: { item: MenuItemFull; qty: number; canOrder: boolean; initiallyOpen?: boolean; favourite: boolean; signedIn: boolean }) {
  const [open, setOpen] = useState(Boolean(initiallyOpen));
  const [stepping, start] = useTransition();
  const [fav, setFav] = useState(favourite);
  const { add, pending, dialog } = useAddToCart();
  const hasOptions = item.variants.length > 0 || item.addons.length > 0;
  const unavailable = item.soldOut || !item.available;
  const fromPrice = item.variants.length ? Math.min(...item.variants.map((v) => v.price)) : item.price;

  return (
    <article id={`item-${item.id}`} className="flex gap-4 border-b border-sand py-5 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <VegMark veg={item.isVeg} />
          {item.tags.slice(0, 2).map((t) => (
            <span key={t} className={cn("text-[10px] font-bold uppercase tracking-wide", t === "bestseller" ? "text-brand-600" : "text-ink-400")}>
              {TAG_LABEL[t] ?? t}
            </span>
          ))}
        </div>
        <h3 className="mt-1 text-base font-semibold text-ink-900">{item.name}</h3>
        <div className="mt-0.5 text-sm font-semibold text-ink-800">
          {item.variants.length > 1 ? <span className="font-normal text-ink-500">from </span> : null}
          {inr(fromPrice)}
        </div>
        <div className="mt-1 flex items-center gap-3 text-xs text-ink-500">
          {item.rating ? (
            <span className="inline-flex items-center gap-0.5 font-semibold text-leaf-700">
              <Star className="size-3 fill-current" /> {item.rating.toFixed(1)}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-0.5">
            <Clock className="size-3" /> {item.prepMinutes} min
          </span>
          {item.orders14d > 0 ? <span>{item.orders14d} ordered recently</span> : null}
        </div>
        {item.description ? <p className="mt-2 line-clamp-2 text-sm text-ink-500">{item.description}</p> : null}
        {signedIn ? (
          <button
            type="button"
            onClick={async () => {
              setFav((f) => !f);
              const r = await toggleFavouriteItemAction(item.id);
              if (!r.ok) {
                setFav((f) => !f);
                toast.error(r.error);
              }
            }}
            className={cn("mt-2 inline-flex items-center gap-1 text-xs font-semibold", fav ? "text-brand-600" : "text-ink-400 hover:text-ink-700")}
            aria-pressed={fav}
          >
            <Heart className={cn("size-3.5", fav && "fill-current")} /> {fav ? "Favourite" : "Save"}
          </button>
        ) : null}
      </div>
      <div className="relative w-32 shrink-0 sm:w-36">
        <button type="button" onClick={() => setOpen(true)} className="block w-full" aria-label={`View ${item.name}`}>
          <FoodImage src={item.imageUrl} alt={item.name} className={cn("aspect-square shadow-card", unavailable && "grayscale")} sizes="144px" />
        </button>
        <div className="absolute inset-x-2 -bottom-3 flex justify-center">
          {unavailable ? (
            <span className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-ink-400 shadow-card">{item.soldOut ? "Sold out today" : "Unavailable"}</span>
          ) : qty > 0 && !hasOptions ? (
            <QtyStepper value={qty} pending={stepping} onChange={(v) => start(async () => { const r = await adjustItemAction(item.id, v - qty); if (!r.ok) toast.error(r.error); })} />
          ) : (
            <button
              type="button"
              disabled={pending || !canOrder}
              onClick={() => (hasOptions ? setOpen(true) : add({ menuItemId: item.id, quantity: 1 }))}
              className="h-10 w-full rounded-xl border border-brand-200 bg-white text-sm font-extrabold uppercase tracking-wide text-brand-600 shadow-card transition hover:bg-brand-50 disabled:opacity-60"
            >
              {qty > 0 ? `Add more (${qty})` : "Add"}
            </button>
          )}
        </div>
        {hasOptions && !unavailable ? <p className="mt-4 text-center text-[10px] text-ink-400">Customisable</p> : null}
      </div>
      <ItemCustomizer item={item} open={open} onOpenChange={setOpen} canOrder={canOrder} />
      {dialog}
    </article>
  );
}
