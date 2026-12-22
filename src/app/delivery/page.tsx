import type { Metadata } from "next";
import Link from "next/link";
import { Bike, Clock, IndianRupee, Inbox, ShieldAlert, Star } from "lucide-react";
import { deliveryRequest } from "@/server/delivery-context";
import { partnerHome } from "@/server/services/delivery";
import { OnlineToggle } from "@/components/delivery/online-toggle";
import { JobCard } from "@/components/delivery/job-card";
import { AcceptRequestButton, OfferButtons } from "@/components/delivery/job-actions";
import { EmptyState } from "@/components/ui/empty-state";
import { greeting } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Home" };

export default async function DeliveryHome() {
  const { actor, db, partner } = await deliveryRequest();
  if (!partner) return null;
  if (partner.status !== "active") {
    return <EmptyState icon={<ShieldAlert />} title="Your partner account is suspended" body="Contact campus operations to get back on the road." />;
  }
  const home = await partnerHome(db, actor);
  const busy = Boolean(home.current);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-500">{greeting()}, {actor.fullName.split(" ")[0]}</p>
        <h1 className="font-display text-2xl font-semibold">{partner.campus} campus deliveries</h1>
      </div>
      <OnlineToggle online={home.partner.is_online} busy={busy} />

      <section className="grid grid-cols-3 gap-3">
        <MiniStat icon={<Bike />} label="Today" value={String(home.stats.todayCount)} hint="deliveries" />
        <MiniStat icon={<IndianRupee />} label="Earned today" value={inr(home.stats.todayEarnings)} hint="demo figures" />
        <MiniStat icon={<Clock />} label="Avg trip" value={home.stats.avgMinutes != null ? `${home.stats.avgMinutes} min` : "—"} hint={<span className="inline-flex items-center gap-0.5"><Star className="size-3" /> {Number(home.partner.rating).toFixed(1)}</span>} />
      </section>

      {home.current ? (
        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">Current delivery</h2>
          <JobCard job={home.current} href={`/delivery/assignments/${home.current.assignmentId}`} highlight />
        </section>
      ) : null}

      {home.offers.length ? (
        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">Offers for you</h2>
          <div className="space-y-3">
            {home.offers.map((j) => (
              <JobCard key={j.assignmentId} job={j}>
                <p className="mb-2 text-xs text-ink-500">Campus ops assigned this to you.{busy ? " Finish your current delivery to accept it." : ""}</p>
                <OfferButtons assignmentId={j.assignmentId!} busy={busy} />
              </JobCard>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <div className="mb-2 flex items-end justify-between">
          <h2 className="font-display text-lg font-semibold">Open requests</h2>
          {home.partner.is_online ? <span className="text-xs text-ink-500">Updates live</span> : null}
        </div>
        {!home.partner.is_online ? (
          <EmptyState icon={<Inbox />} title="Go online to see requests" body="Delivery orders waiting for a partner appear here." />
        ) : home.pool.length ? (
          <div className="space-y-3">
            {home.pool.map((j) => (
              <JobCard key={j.orderId} job={j}>
                {busy ? <p className="mb-2 text-xs text-ink-500">You can carry one delivery at a time.</p> : null}
                <AcceptRequestButton orderId={j.orderId} disabled={busy} />
              </JobCard>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Inbox />} title="No open requests right now" body="New delivery orders appear here as soon as an outlet accepts them." />
        )}
      </section>
      <p className="text-center text-xs text-ink-400">Earnings are demo figures. Routes are simulated — <Link href="/about" className="underline">live GPS isn&apos;t connected</Link>.</p>
    </div>
  );
}

function MiniStat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-sand-dark/60 bg-white p-3 shadow-card">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500 [&_svg]:size-3.5">{icon}{label}</div>
      <p className="mt-1 font-display text-lg font-semibold tabular">{value}</p>
      {hint ? <p className="text-[11px] text-ink-400">{hint}</p> : null}
    </div>
  );
}
