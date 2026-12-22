import type { Metadata } from "next";
import { Inbox } from "lucide-react";
import { requireOutlet } from "@/server/merchant-context";
import { boardCounts, boardOrders, startOfToday } from "@/server/services/merchant";
import { OrderCard } from "@/components/merchant/order-card";
import { VerifyCode } from "@/components/merchant/verify-code";
import { LinkTabs } from "@/components/ui/link-tabs";
import { EmptyState } from "@/components/ui/empty-state";
import type { OrderStatus } from "@/lib/constants";

export const metadata: Metadata = { title: "Orders" };

const TABS: { id: string; label: string; statuses: OrderStatus[]; today?: boolean; empty: string }[] = [
  { id: "new", label: "New", statuses: ["placed"], empty: "No new orders. They appear here instantly when a student pays." },
  { id: "accepted", label: "Accepted", statuses: ["accepted"], empty: "Nothing accepted and waiting to start." },
  { id: "preparing", label: "Preparing", statuses: ["preparing"], empty: "The kitchen is clear." },
  { id: "ready", label: "Ready", statuses: ["ready"], empty: "No orders waiting at the counter." },
  { id: "completed", label: "Completed", statuses: ["completed", "out_for_delivery"], today: true, empty: "No completed orders yet today." },
  { id: "cancelled", label: "Cancelled", statuses: ["cancelled"], today: true, empty: "No cancellations today." },
];

export default async function MerchantOrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab }, m] = await Promise.all([searchParams, requireOutlet()]);
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const [counts, orders] = await Promise.all([
    boardCounts(m.db, m.outlet.id),
    boardOrders(m.db, m.outlet.id, { statuses: current.statuses, since: current.today ? startOfToday() : undefined }),
  ]);
  const countFor: Record<string, number> = { new: counts.placed, accepted: counts.accepted, preparing: counts.preparing, ready: counts.ready, completed: counts.completed, cancelled: counts.cancelled };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">Order board</h1>
          <p className="text-sm text-ink-500">Updates live as students order. Completed and cancelled show today only.</p>
        </div>
        <VerifyCode outletId={m.outlet.id} />
      </div>
      <LinkTabs active={current.id} tabs={TABS.map((t) => ({ key: t.id, href: `/merchant/orders?tab=${t.id}`, label: t.label, count: countFor[t.id] }))} />
      {orders.length ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} outletId={m.outlet.id} />
          ))}
        </div>
      ) : (
        <EmptyState icon={<Inbox />} title={`No ${current.label.toLowerCase()} orders`} body={current.empty} />
      )}
    </div>
  );
}
