"use client";

import { useMemo, useState } from "react";
import type { MenuItemFull } from "@/server/services/catalog";
import { Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { FoodImage } from "@/components/shared/food-image";
import { VegMark } from "@/components/shared/veg-mark";
import { inr } from "@/lib/money";
import { unitPrice } from "@/lib/pricing";
import { cn } from "@/lib/cn";
import { Clock } from "lucide-react";
import { QtyStepper } from "./qty-stepper";
import { useAddToCart } from "./use-add-to-cart";

/** Size, add-ons, quantity and instructions. Prices shown are a preview; the server re-prices from the menu. */
export function ItemCustomizer({ item, open, onOpenChange, canOrder }: { item: MenuItemFull; open: boolean; onOpenChange: (o: boolean) => void; canOrder: boolean }) {
  const defaultVariant = item.variants.find((v) => v.isDefault) ?? item.variants[0] ?? null;
  const [variantId, setVariantId] = useState<string | null>(defaultVariant?.id ?? null);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const { add, pending, dialog } = useAddToCart();

  const variant = item.variants.find((v) => v.id === variantId) ?? null;
  const unit = useMemo(() => unitPrice(item.price, variant?.price, item.addons.filter((a) => addonIds.includes(a.id)).map((a) => a.price)), [item, variant, addonIds]);

  return (
    <>
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        sheet
        size="md"
        title={
          <span className="flex items-center gap-2">
            <VegMark veg={item.isVeg} /> {item.name}
          </span>
        }
        description={item.description ?? undefined}
        footer={
          <div className="flex w-full items-center gap-3">
            <QtyStepper value={qty} min={1} onChange={setQty} />
            <Button
              size="lg"
              className="flex-1"
              loading={pending}
              disabled={!canOrder || item.soldOut || !item.available}
              onClick={() =>
                add({ menuItemId: item.id, variantId, addonIds, quantity: qty, instructions: note.trim() || null }, () => {
                  onOpenChange(false);
                  setQty(1);
                  setNote("");
                  setAddonIds([]);
                })
              }
            >
              {canOrder ? `Add ${qty} · ${inr(unit * qty)}` : "Outlet not taking orders"}
            </Button>
          </div>
        }
      >
        <FoodImage src={item.imageUrl} alt={item.name} className="aspect-[16/9]" sizes="480px" />
        <div className="mt-3 flex items-center gap-3 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" /> about {item.prepMinutes} min to prepare
          </span>
        </div>

        {item.variants.length ? (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold text-ink-900">Size</legend>
            <div className="space-y-2">
              {item.variants.map((v) => (
                <label key={v.id} className={cn("flex cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 text-sm transition", v.id === variantId ? "border-brand-400 bg-brand-50" : "border-sand-dark hover:border-ink-300")}>
                  <span className="flex items-center gap-3">
                    <input type="radio" name="variant" className="accent-brand-500" checked={v.id === variantId} onChange={() => setVariantId(v.id)} />
                    {v.name}
                  </span>
                  <span className="font-semibold">{inr(v.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {item.addons.length ? (
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold text-ink-900">
              Add-ons <span className="font-normal text-ink-400">(optional)</span>
            </legend>
            <div className="space-y-2">
              {item.addons.map((a) => {
                const on = addonIds.includes(a.id);
                return (
                  <label key={a.id} className={cn("flex items-center justify-between rounded-2xl border px-4 py-3 text-sm transition", !a.available ? "cursor-not-allowed opacity-50" : "cursor-pointer", on ? "border-brand-400 bg-brand-50" : "border-sand-dark hover:border-ink-300")}>
                    <span className="flex items-center gap-3">
                      <input type="checkbox" className="accent-brand-500" disabled={!a.available} checked={on} onChange={() => setAddonIds((ids) => (on ? ids.filter((x) => x !== a.id) : [...ids, a.id]))} />
                      <VegMark veg={a.isVeg} className="size-3.5" />
                      {a.name}
                      {!a.available ? <span className="text-xs text-ink-400">(unavailable)</span> : null}
                    </span>
                    <span className="font-semibold">+{inr(a.price)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <div className="mt-5">
          <label htmlFor={`note-${item.id}`} className="mb-2 block text-sm font-semibold text-ink-900">
            Special instructions <span className="font-normal text-ink-400">(optional)</span>
          </label>
          <Textarea id={`note-${item.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. less spicy, no onion" className="min-h-16" />
        </div>
      </Modal>
      {dialog}
    </>
  );
}
