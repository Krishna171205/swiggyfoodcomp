import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOutlet } from "@/server/merchant-context";
import { merchantMenu } from "@/server/services/merchant";
import { ItemForm } from "@/components/merchant/item-form";

export const metadata: Metadata = { title: "New item" };

export default async function NewItemPage() {
  const m = await requireOutlet();
  const menu = await merchantMenu(m.db, m.outlet.id);
  return (
    <div className="space-y-5">
      <Link href="/merchant/menu" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" /> Menu</Link>
      <h1 className="font-display text-2xl font-semibold sm:text-3xl">New menu item</h1>
      <ItemForm
        outletId={m.outlet.id}
        categories={menu.categories.map((c) => ({ id: c.id, name: c.name }))}
        initial={{ categoryId: menu.categories[0]?.id ?? null, name: "", description: "", price: "", imageUrl: null, isVeg: true, foodCategory: "snacks", tags: [], prepMinutes: "8", isAvailable: true, variants: [], addons: [] }}
      />
    </div>
  );
}
