import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Gauge, Timer, Info } from "lucide-react";
import { requireOutlet } from "@/server/merchant-context";
import { outletSlotBoard } from "@/server/services/slots";
import { SlotRow } from "@/components/merchant/slot-row";
import { Stat } from "@/components/ui/stat";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Smart Slots" };

export default async function SlotsPage() {
  const m = await requireOutlet();
  // prepMinutes 0: staff see every upcoming window, not just the ones a new order could still make.
  const board = await outletSlotBoard(m.db, m.outlet.id, { prepMinutes: 0 });
  const booked = board.slots.reduce((s, x) => s + x.booked, 0);
  const capacity = board.slots.filter((s) => s.status !== "blocked").reduce((s, x) => s + x.capacity, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Smart Slots</h1>
        <p className="max-w-2xl text-sm text-ink-500">
          Students book a {board.intervalMin}-minute window instead of queueing. Each window takes up to {board.maxPerSlot} orders by default. Pause a window or change its capacity
          here; change the defaults in <Link href="/merchant/settings" className="font-semibold text-brand-600">outlet settings</Link>.
        </p>
      </div>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Upcoming windows" value={board.slots.length} icon={<CalendarClock />} hint={`Next ${Math.round(board.slots.length * board.intervalMin / 60)} h shown`} />
        <Stat label="Booked" value={`${booked} / ${capacity}`} icon={<Gauge />} tone="brand" hint="Across open windows" />
        <Stat label="Cooking now" value={`${board.preparingNow} / ${board.maxConcurrent}`} icon={<Timer />} tone={board.workloadDelayMin ? "warning" : "success"} hint={board.workloadDelayMin ? `New orders pushed back ${board.workloadDelayMin} min` : "Kitchen has room"} />
        <Stat label="Buffer" value={`${board.bufferMin} min`} hint="Added before the first bookable slot" />
      </section>
      {board.relaxHours ? (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <Info className="mt-0.5 size-3.5 shrink-0" /> Demo setting “relax opening hours” is on, so slots are offered around the clock. Admins can turn it off in platform settings.
        </p>
      ) : null}
      {board.slots.length ? (
        <ul className="divide-y divide-sand overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card">
          {board.slots.map((s) => (
            <SlotRow key={s.start.toISOString()} outletId={m.outlet.id} slot={{ start: s.start.toISOString(), end: s.end.toISOString(), capacity: s.capacity, booked: s.booked, status: s.status }} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={<CalendarClock />} title="No upcoming slots" body="The outlet is closed for the rest of today, or the booking horizon has passed." />
      )}
    </div>
  );
}
