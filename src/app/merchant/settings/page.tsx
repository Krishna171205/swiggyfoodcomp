import type { Metadata } from "next";
import { requireOutlet } from "@/server/merchant-context";
import { outletSettings } from "@/server/services/merchant";
import { OutletSettingsForm } from "@/components/merchant/settings-form";

export const metadata: Metadata = { title: "Outlet settings" };

export default async function MerchantSettingsPage() {
  const m = await requireOutlet();
  const { outlet: o, hours } = await outletSettings(m.db, m.outlet.id);
  const byDay = new Map(hours.map((h) => [h.day_of_week, h]));
  const hhmm = (t: string | undefined, fallback: string) => (t ? t.slice(0, 5) : fallback);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Outlet settings</h1>
        <p className="text-sm text-ink-500">Open, pause or temporarily close from the status button at the top of every page. Every change here is recorded in the audit log.</p>
      </div>
      <OutletSettingsForm
        outletId={m.outlet.id}
        initial={{
          name: String(o.name), tagline: (o.tagline as string | null) ?? null, description: (o.description as string | null) ?? null, cuisines: (o.cuisines as string[]) ?? [],
          bannerUrl: (o.banner_url as string | null) ?? null, minOrderValue: Number(o.min_order_value), packagingFee: Number(o.packaging_fee), avgPrepMinutes: Number(o.avg_prep_minutes),
          slotIntervalMinutes: Number(o.slot_interval_minutes), maxOrdersPerSlot: Number(o.max_orders_per_slot), maxConcurrentPreparing: Number(o.max_concurrent_preparing),
          supportsPickup: Boolean(o.supports_pickup), supportsDelivery: Boolean(o.supports_delivery), acceptsCash: Boolean(o.accepts_cash),
          batchKitchenEnabled: Boolean(o.batch_kitchen_enabled), batchWindowMinutes: Number(o.batch_window_minutes),
          hours: [1, 2, 3, 4, 5, 6, 7].map((day) => {
            const h = byDay.get(day);
            return { day, opens: hhmm(h?.opens, "09:00"), closes: hhmm(h?.closes, "22:00"), isClosed: h?.is_closed ?? false };
          }),
        }}
      />
    </div>
  );
}
