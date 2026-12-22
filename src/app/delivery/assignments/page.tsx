import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { deliveryRequest } from "@/server/delivery-context";
import { partnerJobs } from "@/server/services/delivery";
import { JobCard } from "@/components/delivery/job-card";
import { OfferButtons } from "@/components/delivery/job-actions";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Jobs" };

export default async function DeliveryJobs() {
  const { actor, db } = await deliveryRequest();
  const [current, offers] = await Promise.all([
    partnerJobs(db, actor.id, ["accepted", "at_merchant", "picked_up", "en_route", "at_customer"]),
    partnerJobs(db, actor.id, ["assigned"]),
  ]);
  const busy = current.length > 0;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">Your jobs</h1>
      <section>
        <h2 className="mb-2 font-display text-lg font-semibold">In progress</h2>
        {current.length ? (
          <div className="space-y-3">{current.map((j) => <JobCard key={j.assignmentId} job={j} href={`/delivery/assignments/${j.assignmentId}`} highlight />)}</div>
        ) : (
          <EmptyState icon={<ClipboardList />} title="No delivery in progress" body={<>Accept an open request from <Link href="/delivery" className="font-semibold text-brand-600">Home</Link>.</>} />
        )}
      </section>
      <section>
        <h2 className="mb-2 font-display text-lg font-semibold">Offers waiting for you</h2>
        {offers.length ? (
          <div className="space-y-3">
            {offers.map((j) => (
              <JobCard key={j.assignmentId} job={j}>
                <OfferButtons assignmentId={j.assignmentId!} busy={busy} />
              </JobCard>
            ))}
          </div>
        ) : <p className="rounded-2xl border border-dashed border-sand-dark bg-white p-4 text-sm text-ink-500">No offers. Campus ops can assign jobs to you directly when you&apos;re online.</p>}
      </section>
    </div>
  );
}
