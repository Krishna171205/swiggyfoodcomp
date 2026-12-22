import type { Metadata } from "next";
import Link from "next/link";
import { requireOutlet } from "@/server/merchant-context";
import { merchantMenu } from "@/server/services/merchant";
import { MenuManager } from "@/components/merchant/menu-manager";

export const metadata: Metadata = { title: "Menu" };

export default async function MerchantMenuPage() {
  const m = await requireOutlet();
  const menu = await merchantMenu(m.db, m.outlet.id);
  const live = menu.items.filter((i) => !i.archived);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Menu</h1>
        <p className="text-sm text-ink-500">
          {live.length} items · {live.filter((i) => i.soldOut).length} sold out today · {live.filter((i) => !i.isAvailable).length} hidden. Changes reach students immediately
          {m.outlet.status === "active" ? <> — <Link href={`/outlets/${m.outlet.slug}`} target="_blank" className="font-semibold text-brand-600">see the student view</Link></> : null}.
        </p>
      </div>
      <MenuManager outletId={m.outlet.id} menu={menu} />
    </div>
  );
}
