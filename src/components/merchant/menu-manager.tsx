"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Ban, Check, Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { MenuState } from "@/server/services/merchant";
import { deleteCategoryAction, itemFlagAction, saveCategoryAction } from "@/app/actions/merchant";
import { useAction } from "@/components/ui/use-action";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { FoodImage } from "@/components/shared/food-image";
import { VegMark } from "@/components/shared/veg-mark";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";

type Item = MenuState["items"][number];

export function MenuManager({ outletId, menu }: { outletId: string; menu: MenuState }) {
  const [text, setText] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const needle = text.trim().toLowerCase();
  const match = (i: Item) => !needle || i.name.toLowerCase().includes(needle);
  const live = menu.items.filter((i) => !i.archived && match(i));
  const archived = menu.items.filter((i) => i.archived && match(i));
  const known = new Set(menu.categories.map((c) => c.id));
  const groups = [
    ...menu.categories.map((c) => ({ cat: c, items: live.filter((i) => i.categoryId === c.id) })),
    { cat: null, items: live.filter((i) => !i.categoryId || !known.has(i.categoryId)) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Find an item" className="pl-9" aria-label="Find an item" />
        </label>
        <CategoryDialog outletId={outletId} />
        <Link href="/merchant/menu/new" className={buttonClass("primary", "md")}>
          <Plus className="size-4" /> New item
        </Link>
      </div>

      {groups.map(({ cat, items }) =>
        cat || items.length ? (
          <section key={cat?.id ?? "none"} className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-sand px-4 py-3">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold">
                {cat?.name ?? "No section"} <span className="text-sm font-normal text-ink-400">({items.length})</span>
                {cat && !cat.isActive ? <Badge tone="warning">Hidden from students</Badge> : null}
              </h2>
              {cat ? <CategoryActions outletId={outletId} cat={cat} empty={menu.items.every((i) => i.categoryId !== cat.id || i.archived)} /> : null}
            </header>
            {items.length ? (
              <ul className="divide-y divide-sand">
                {items.map((i) => <ItemRow key={i.id} item={i} />)}
              </ul>
            ) : (
              <p className="px-4 py-5 text-sm text-ink-400">No items in this section{needle ? " match your search" : ""}.</p>
            )}
          </section>
        ) : null,
      )}

      {archived.length ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-sand-dark bg-white/60">
          <button type="button" onClick={() => setShowArchived((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-ink-600">
            Archived items ({archived.length}) <span className="text-brand-600">{showArchived ? "Hide" : "Show"}</span>
          </button>
          {showArchived ? <ul className="divide-y divide-sand border-t border-sand">{archived.map((i) => <ItemRow key={i.id} item={i} />)}</ul> : null}
        </section>
      ) : null}
    </div>
  );
}

function ItemRow({ item }: { item: Item }) {
  const flag = useAction(itemFlagAction, { success: (name) => `${name} updated` });
  const state = item.archived ? "Archived" : item.soldOut ? "Sold out today" : item.isAvailable ? "On menu" : "Hidden";
  return (
    <li className={cn("flex flex-wrap items-center gap-3 px-4 py-3", (item.archived || !item.isAvailable || item.soldOut) && "bg-cream/60")}>
      <FoodImage src={item.imageUrl} alt={item.name} className={cn("size-14 shrink-0 rounded-xl", (item.soldOut || !item.isAvailable) && "grayscale")} sizes="56px" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <VegMark veg={item.isVeg} />
          <span className="font-semibold text-ink-900">{item.name}</span>
          <Badge tone={item.archived ? "neutral" : item.soldOut ? "danger" : item.isAvailable ? "success" : "warning"}>{state}</Badge>
        </p>
        <p className="text-xs text-ink-500">
          {item.variants.length ? `${item.variants.map((v) => `${v.name} ${inr(v.price)}`).join(" · ")}` : inr(item.price)} · {item.prepMinutes} min
          {item.addons.length ? ` · ${item.addons.length} add-on${item.addons.length > 1 ? "s" : ""}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {item.archived ? (
          <Button size="xs" variant="outline" icon={<ArchiveRestore className="size-3.5" />} loading={flag.pending} onClick={() => flag.run(item.id, "restore")}>Restore</Button>
        ) : (
          <>
            {item.soldOut ? (
              <Button size="xs" variant="success" icon={<Check className="size-3.5" />} loading={flag.pending} onClick={() => flag.run(item.id, "back_in_stock")}>Back in stock</Button>
            ) : (
              <Button size="xs" variant="outline" icon={<Ban className="size-3.5" />} loading={flag.pending} onClick={() => flag.run(item.id, "sold_out_today")}>Sold out today</Button>
            )}
            <Button
              size="xs"
              variant="ghost"
              icon={item.isAvailable ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              loading={flag.pending}
              onClick={() => flag.run(item.id, item.isAvailable ? "unavailable" : "available")}
            >
              {item.isAvailable ? "Hide" : "Show"}
            </Button>
            <Link href={`/merchant/menu/${item.id}`} className={buttonClass("ghost", "xs")}><Pencil className="size-3.5" /> Edit</Link>
            <ConfirmButton
              size="xs"
              variant="ghost"
              icon={<Archive className="size-3.5" />}
              title={`Archive ${item.name}?`}
              description="It disappears from the student menu. Past orders keep their history, and you can restore it any time."
              confirmLabel="Archive"
              confirmVariant="danger"
              onConfirm={async () => {
                const r = await itemFlagAction(item.id, "archive");
                if (!r.ok) {
                  toast.error(r.error);
                  return false;
                }
                toast.success(`${item.name} archived`);
              }}
            >
              <span className="sr-only">Archive</span>
            </ConfirmButton>
          </>
        )}
      </div>
    </li>
  );
}

function CategoryDialog({ outletId, cat }: { outletId: string; cat?: { id: string; name: string } }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(cat?.name ?? "");
  const save = useAction(saveCategoryAction, { onSuccess: () => { setOpen(false); if (!cat) setName(""); } });
  return (
    <>
      {cat ? (
        <Button size="xs" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setOpen(true)}>Rename</Button>
      ) : (
        <Button variant="outline" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Section</Button>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={cat ? "Rename section" : "New menu section"}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={save.pending} disabled={!name.trim()} onClick={() => save.run(outletId, { id: cat?.id, name })}>Save</Button>
          </>
        }
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Rolls & Wraps" aria-label="Section name" autoFocus />
      </Modal>
    </>
  );
}

function CategoryActions({ outletId, cat, empty }: { outletId: string; cat: { id: string; name: string; isActive: boolean }; empty: boolean }) {
  const toggle = useAction(saveCategoryAction, { success: cat.isActive ? "Section hidden" : "Section visible" });
  return (
    <div className="flex items-center gap-1">
      <CategoryDialog outletId={outletId} cat={cat} />
      <Button size="xs" variant="ghost" icon={cat.isActive ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} loading={toggle.pending} onClick={() => toggle.run(outletId, { id: cat.id, name: cat.name, isActive: !cat.isActive })}>
        {cat.isActive ? "Hide" : "Show"}
      </Button>
      {empty ? (
        <ConfirmButton
          size="xs"
          variant="ghost"
          icon={<Trash2 className="size-3.5" />}
          title={`Delete “${cat.name}”?`}
          description="The section is empty, so nothing else changes."
          confirmLabel="Delete"
          confirmVariant="danger"
          onConfirm={async () => {
            const r = await deleteCategoryAction(outletId, cat.id);
            if (!r.ok) {
              toast.error(r.error);
              return false;
            }
          }}
        >
          <span className="sr-only">Delete section</span>
        </ConfirmButton>
      ) : null}
    </div>
  );
}
