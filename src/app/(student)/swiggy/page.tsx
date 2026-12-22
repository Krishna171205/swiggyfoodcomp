import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { requireActor } from "@/server/auth/session";
import { studentContext } from "@/server/student-context";
import { swiggyStatus } from "@/server/integrations/swiggy";
import { PoweredBySwiggy, SwiggyConnectPanel, SwiggyGridSkeleton, SwiggyNotice } from "@/components/swiggy/swiggy-ui";
import { SwiggyActiveOrders, SwiggyRestaurantResults } from "@/components/swiggy/swiggy-sections";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Beyond campus" };

const CHIPS = ["Biryani", "Pizza", "Burger", "North Indian", "Chinese", "Rolls", "Desserts", "Healthy"];

/** Restaurants delivering to campus, read live from Swiggy's MCP for the signed-in student. */
export default async function BeyondCampusPage({ searchParams }: { searchParams: Promise<{ q?: string; swiggy?: string; reason?: string }> }) {
  const sp = await searchParams;
  const actor = await requireActor(["student"], "/swiggy");
  const [{ campus }, status] = await Promise.all([studentContext(), swiggyStatus(actor.id)]);
  const q = (sp.q ?? "").trim().slice(0, 80) || "Biryani";
  const where = campus?.short_name ?? "campus";

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <SwiggyNotice state={sp.swiggy} reason={sp.reason} />

      <header className="relative isolate overflow-hidden rounded-[28px] bg-ink-900 p-6 text-white shadow-lift sm:p-10">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-40 size-[460px] rounded-full bg-[radial-gradient(closest-side,rgb(255_106_19/0.38),transparent)]" />
        <div aria-hidden className="bg-grain pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay" />
        <div className="relative max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-300">Beyond campus</p>
          <h1 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight tracking-tight sm:text-[42px]">Restaurants delivering to {where}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-white/65">
            Live from Swiggy, for your own Swiggy account. Campus outlets keep Grabbit&apos;s pickup slots; these are regular Swiggy restaurants, shown read-only.
          </p>
          <PoweredBySwiggy tone="dark" className="mt-4" />
          {status.connected ? (
            <form action="/swiggy" role="search" className="mt-6 flex max-w-xl items-center gap-2 rounded-2xl bg-white p-1.5 pl-4 text-ink-900">
              <Search className="size-5 shrink-0 text-brand-500" aria-hidden />
              <input name="q" defaultValue={sp.q ?? ""} placeholder="Cuisine, dish or restaurant" aria-label="Search Swiggy restaurants near campus" className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] outline-none placeholder:text-ink-400" />
              <button type="submit" className="h-11 shrink-0 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600">Search</button>
            </form>
          ) : null}
        </div>
      </header>

      {!status.connected ? (
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card sm:p-6">
          <h2 className="font-display text-lg font-semibold">Connect your Swiggy account to see restaurants near campus</h2>
          <p className="mb-4 mt-1 text-sm text-ink-500">Everything else in Grabbit works without it. Connecting is optional and you can remove it at any time.</p>
          <SwiggyConnectPanel status={status} back="/swiggy" />
        </section>
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-500">Your Swiggy orders</h2>
            <Suspense fallback={<div className="h-20 animate-pulse rounded-2xl bg-sand" />}>
              <SwiggyActiveOrders userId={actor.id} back="/swiggy" />
            </Suspense>
          </section>

          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-[22px] font-semibold tracking-tight sm:text-[26px]">Results for “{q}”</h2>
              <PoweredBySwiggy />
            </div>
            <div className="scrollbar-none -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {CHIPS.map((c) => (
                <Link
                  key={c}
                  href={`/swiggy?q=${encodeURIComponent(c)}`}
                  aria-current={c.toLowerCase() === q.toLowerCase() ? "true" : undefined}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition",
                    c.toLowerCase() === q.toLowerCase() ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-700 ring-sand-dark hover:ring-ink-300",
                  )}
                >
                  {c}
                </Link>
              ))}
            </div>
            <Suspense key={q} fallback={<SwiggyGridSkeleton />}>
              <SwiggyRestaurantResults userId={actor.id} campusCode={campus?.code ?? null} query={q} back="/swiggy" />
            </Suspense>
          </section>

          <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <SwiggyConnectPanel status={status} back="/swiggy" />
          </section>
        </>
      )}
    </div>
  );
}
