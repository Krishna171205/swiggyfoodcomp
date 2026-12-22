"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Plus, Trash2, Images, Upload } from "lucide-react";
import { saveItemAction, uploadImageAction } from "@/app/actions/merchant";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Modal } from "@/components/ui/dialog";
import { FoodImage } from "@/components/shared/food-image";
import { FOOD_CATEGORIES, ITEM_TAGS, TAG_LABEL } from "@/lib/constants";
import { FOOD_LIBRARY, libraryUrl } from "@/lib/food-library";
import { cn } from "@/lib/cn";

export interface ItemDraft {
  id?: string;
  categoryId: string | null;
  name: string;
  description: string;
  price: string;
  imageUrl: string | null;
  isVeg: boolean;
  foodCategory: string;
  tags: string[];
  prepMinutes: string;
  isAvailable: boolean;
  variants: { id?: string; name: string; price: string; isDefault: boolean }[];
  addons: { id?: string; name: string; price: string; isVeg: boolean }[];
}

export function ItemForm({ outletId, categories, initial }: { outletId: string; categories: { id: string; name: string }[]; initial: ItemDraft }) {
  const router = useRouter();
  const [d, setD] = useState<ItemDraft>(initial);
  const [saving, startSave] = useTransition();
  const [uploading, startUpload] = useTransition();
  const [library, setLibrary] = useState(false);
  const [errors, setErrors] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = <K extends keyof ItemDraft>(k: K, v: ItemDraft[K]) => setD((s) => ({ ...s, [k]: v }));

  const upload = (f: File) =>
    startUpload(async () => {
      const fd = new FormData();
      fd.set("file", f);
      const r = await uploadImageAction(fd);
      if (r.ok) {
        set("imageUrl", r.data);
        toast.success("Photo uploaded");
      } else toast.error(r.error);
    });

  const save = () =>
    startSave(async () => {
      setErrors(null);
      const r = await saveItemAction(outletId, {
        id: d.id,
        categoryId: d.categoryId || null,
        name: d.name,
        description: d.description || null,
        price: Number(d.price),
        imageUrl: d.imageUrl,
        isVeg: d.isVeg,
        foodCategory: d.foodCategory,
        tags: d.tags,
        prepMinutes: Number(d.prepMinutes),
        isAvailable: d.isAvailable,
        variants: d.variants.map((v) => ({ id: v.id, name: v.name, price: Number(v.price), isDefault: v.isDefault })),
        addons: d.addons.map((a) => ({ id: a.id, name: a.name, price: Number(a.price), isVeg: a.isVeg })),
      });
      if (r.ok) {
        toast.success(d.id ? "Item updated" : "Item added to your menu");
        router.push("/merchant/menu");
      } else {
        setErrors(r.error);
        toast.error(r.error);
      }
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]"
    >
      <div className="space-y-6">
        <Section title="Basics">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2">
              <Input value={d.name} onChange={(e) => set("name", e.target.value)} required maxLength={80} placeholder="e.g. Paneer Kathi Roll" />
            </Field>
            <Field label="Description" className="sm:col-span-2" hint="One line students read before ordering.">
              <Textarea value={d.description} onChange={(e) => set("description", e.target.value)} rows={2} maxLength={240} />
            </Field>
            <Field label="Base price (₹)" hint={d.variants.length ? "Size prices below replace this." : undefined}>
              <Input type="number" inputMode="decimal" min={0} max={5000} step="1" value={d.price} onChange={(e) => set("price", e.target.value)} required />
            </Field>
            <Field label="Prep time (minutes)" hint="Drives Smart Slot timing.">
              <Input type="number" min={1} max={120} value={d.prepMinutes} onChange={(e) => set("prepMinutes", e.target.value)} required />
            </Field>
            <Field label="Menu section">
              <Select value={d.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)}>
                <option value="">No section</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Food category" hint="Used for campus search and filters.">
              <Select value={d.foodCategory} onChange={(e) => set("foodCategory", e.target.value)}>
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-6">
            <label className="flex items-center gap-3 text-sm font-medium">
              <Switch checked={d.isVeg} onChange={(v) => set("isVeg", v)} label="Vegetarian" /> Vegetarian
            </label>
            <label className="flex items-center gap-3 text-sm font-medium">
              <Switch checked={d.isAvailable} onChange={(v) => set("isAvailable", v)} label="Available" /> Available to order
            </label>
          </div>
          <div className="mt-4">
            <p className="mb-2 text-sm font-medium text-ink-800">Tags</p>
            <div className="flex flex-wrap gap-2">
              {ITEM_TAGS.map((t) => {
                const on = d.tags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("tags", on ? d.tags.filter((x) => x !== t) : [...d.tags, t])}
                    className={cn("rounded-full border px-3 py-1 text-xs font-semibold", on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-sand-dark text-ink-600 hover:border-ink-300")}
                  >
                    {TAG_LABEL[t]}
                  </button>
                );
              })}
            </div>
          </div>
        </Section>

        <Section
          title="Sizes"
          subtitle="Optional. Each size has its own price; one is the default."
          action={<Button size="xs" variant="outline" icon={<Plus className="size-3.5" />} onClick={() => set("variants", [...d.variants, { name: "", price: d.price, isDefault: d.variants.length === 0 }])}>Add size</Button>}
        >
          {d.variants.length ? (
            <div className="space-y-2">
              {d.variants.map((v, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_110px_auto_auto] items-center gap-2">
                  <Input value={v.name} placeholder="e.g. Large" aria-label="Size name" onChange={(e) => set("variants", d.variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <Input type="number" min={0} value={v.price} aria-label="Size price" onChange={(e) => set("variants", d.variants.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
                  <label className="flex items-center gap-1.5 text-xs text-ink-600">
                    <input type="radio" name="default-variant" checked={v.isDefault} onChange={() => set("variants", d.variants.map((x, j) => ({ ...x, isDefault: j === i })))} className="accent-brand-500" /> Default
                  </label>
                  <button type="button" aria-label="Remove size" className="rounded-lg p-2 text-ink-400 hover:bg-sand hover:text-nonveg" onClick={() => {
                    const next = d.variants.filter((_, j) => j !== i);
                    if (next.length && !next.some((x) => x.isDefault)) next[0] = { ...next[0], isDefault: true };
                    set("variants", next);
                  }}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-500">One size only.</p>
          )}
        </Section>

        <Section
          title="Add-ons"
          subtitle="Optional extras students can tick."
          action={<Button size="xs" variant="outline" icon={<Plus className="size-3.5" />} onClick={() => set("addons", [...d.addons, { name: "", price: "10", isVeg: d.isVeg }])}>Add add-on</Button>}
        >
          {d.addons.length ? (
            <div className="space-y-2">
              {d.addons.map((a, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_110px_auto_auto] items-center gap-2">
                  <Input value={a.name} placeholder="e.g. Extra cheese" aria-label="Add-on name" onChange={(e) => set("addons", d.addons.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <Input type="number" min={0} value={a.price} aria-label="Add-on price" onChange={(e) => set("addons", d.addons.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
                  <label className="flex items-center gap-1.5 text-xs text-ink-600">
                    <input type="checkbox" checked={a.isVeg} onChange={(e) => set("addons", d.addons.map((x, j) => (j === i ? { ...x, isVeg: e.target.checked } : x)))} className="accent-leaf-600" /> Veg
                  </label>
                  <button type="button" aria-label="Remove add-on" className="rounded-lg p-2 text-ink-400 hover:bg-sand hover:text-nonveg" onClick={() => set("addons", d.addons.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-500">No add-ons.</p>
          )}
        </Section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Section title="Photo">
          <FoodImage src={d.imageUrl} alt={d.name || "Item photo"} className="aspect-square" sizes="320px" priority />
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button size="sm" variant="outline" icon={<Upload className="size-4" />} loading={uploading} onClick={() => file.current?.click()}>Upload</Button>
            <Button size="sm" variant="outline" icon={<Images className="size-4" />} onClick={() => setLibrary(true)}>Library</Button>
          </div>
          {d.imageUrl ? (
            <button type="button" className="mt-2 text-xs font-semibold text-ink-500 hover:text-nonveg" onClick={() => set("imageUrl", null)}>Remove photo</button>
          ) : (
            <p className="mt-2 flex items-center gap-1 text-xs text-ink-400"><ImagePlus className="size-3.5" /> JPG, PNG or WebP up to 2 MB</p>
          )}
        </Section>
        {errors ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{errors}</p> : null}
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-1" loading={saving}>{d.id ? "Save changes" : "Add to menu"}</Button>
          <Button size="lg" variant="ghost" onClick={() => router.push("/merchant/menu")}>Cancel</Button>
        </div>
      </aside>

      <Modal open={library} onOpenChange={setLibrary} title="Photo library" description="Bundled demo photos you can use for any item." size="xl">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {FOOD_LIBRARY.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                set("imageUrl", libraryUrl(n));
                setLibrary(false);
              }}
              className={cn("overflow-hidden rounded-xl ring-2 ring-transparent transition hover:ring-brand-400", d.imageUrl === libraryUrl(n) && "ring-brand-500")}
              title={n.replace(/-/g, " ")}
            >
              <FoodImage src={libraryUrl(n)} alt={n.replace(/-/g, " ")} className="aspect-square" rounded={false} sizes="120px" />
            </button>
          ))}
        </div>
      </Modal>
    </form>
  );
}

function Section({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold">{title}</h2>
          {subtitle ? <p className="text-xs text-ink-500">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
