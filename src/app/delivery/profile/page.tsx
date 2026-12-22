import type { Metadata } from "next";
import Link from "next/link";
import { Bike, CalendarDays, MapPin, Star } from "lucide-react";
import { deliveryRequest } from "@/server/delivery-context";
import { partnerHome } from "@/server/services/delivery";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { fmtDate } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Profile" };

const VEHICLE: Record<string, string> = { bicycle: "Bicycle", ev_scooter: "EV scooter", on_foot: "On foot", scooter: "Scooter" };

export default async function DeliveryProfile() {
  const { actor, db, partner } = await deliveryRequest();
  if (!partner) return null;
  const home = partner.status === "active" ? await partnerHome(db, actor) : null;
  return (
    <div className="space-y-5">
      <section className="rounded-[var(--radius-card)] bg-ink-900 p-5 text-white">
        <div className="flex items-center gap-4">
          <div className="grid size-14 place-items-center rounded-full bg-brand-500 font-display text-xl font-semibold">{actor.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("")}</div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-semibold">{actor.fullName}</h1>
            <p className="truncate text-sm text-white/70">{actor.email}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <Item icon={<Star />} label="Rating">{Number(partner.rating).toFixed(1)} / 5</Item>
          <Item icon={<Bike />} label="Vehicle">{VEHICLE[partner.vehicle_type] ?? partner.vehicle_type}</Item>
          <Item icon={<MapPin />} label="Campus">{partner.campus}</Item>
          <Item icon={<CalendarDays />} label="Partner since">{fmtDate(partner.created_at)}</Item>
        </dl>
      </section>
      {home ? (
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-sand-dark/60 bg-white p-4 shadow-card"><p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Deliveries</p><p className="mt-1 font-display text-2xl font-semibold">{home.stats.totalCount}</p></div>
          <div className="rounded-2xl border border-sand-dark/60 bg-white p-4 shadow-card"><p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Total earned</p><p className="mt-1 font-display text-2xl font-semibold">{inr(home.stats.totalEarnings)}</p><p className="text-[11px] text-ink-400">demo figures</p></div>
        </section>
      ) : null}
      <section className="rounded-2xl border border-sand-dark/60 bg-white p-4 text-sm text-ink-600 shadow-card">
        <p className="font-semibold text-ink-900">How verification works</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>The outlet releases food only after scanning your single-use handoff code.</li>
          <li>A delivery completes only with the student&apos;s 4-digit OTP, checked on the server (5 attempts).</li>
          <li>Routes are simulated on a schematic campus map — no live GPS is connected.</li>
        </ul>
        <p className="mt-3">Vehicle and payout details are managed by campus operations in this prototype. <Link href="/about" className="font-semibold text-brand-600">About this prototype</Link></p>
      </section>
      <SignOutButton className="w-full" />
    </div>
  );
}

function Item({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/10 p-3">
      <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/60 [&_svg]:size-3.5">{icon}{label}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  );
}
