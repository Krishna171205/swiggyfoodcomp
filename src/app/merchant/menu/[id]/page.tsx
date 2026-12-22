import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOutlet } from "@/server/merchant-context";
import { merchantMenu } from "@/server/services/merchant";
import { ItemForm } from "@/components/merchant/item-form";
import { NotFoundPanel } from "@/components/shared/not-found-panel";

export const metadata: Metadata = { title: "Edit item" };

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, m] = await Promise.all([params, requireOutlet()]);
  const menu = await merchantMenu(m.db, m.outlet.id);
  // Only items from the outlet being managed can be edited here.
  const item = menu.items.find((i) => i.id === id);
  if (!item) return <NotFoundPanel title="Menu item not found" body="It may have been deleted, or it belongs to another outlet." href="/merchant/menu" cta="Back to menu" />;
  return (
    <div className="space-y-5">
      <Link href="/merchant/menu" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" /> Menu</Link>
      <h1 className="font-display text-2xl font-semibold sm:text-3xl">Edit {item.name}</h1>
      <ItemForm
        outletId={m.outlet.id}
        categories={menu.categories.map((c) => ({ id: c.id, name: c.name }))}
        initial={{
          id: item.id, categoryId: item.categoryId, name: item.name, description: item.description ?? "", price: String(item.price), imageUrl: item.imageUrl, isVeg: item.isVeg,
          foodCategory: item.foodCategory, tags: item.tags, prepMinutes: String(item.prepMinutes), isAvailable: item.isAvailable,
          variants: item.variants.map((v) => ({ id: v.id, name: v.name, price: String(v.price), isDefault: v.isDefault })),
          addons: item.addons.map((a) => ({ id: a.id, name: a.name, price: String(a.price), isVeg: a.isVeg })),
        }}
      />
    </div>
  );
}
