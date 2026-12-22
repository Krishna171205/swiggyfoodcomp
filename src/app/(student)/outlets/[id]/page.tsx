import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bike, Clock, MapPin, ShoppingBag, Star, Wallet, BadgePercent, CalendarClock, AlertTriangle } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { getOutletDetail } from "@/server/services/catalog";
import { cartQuantities } from "@/server/services/cart";
import { favouriteIds } from "@/server/services/student";
import { FoodImage } from "@/components/shared/food-image";
import { FavouriteOutletButton } from "@/components/student/favourite-outlet-button";
import { OutletMenu } from "@/components/student/outlet-menu";
import { fmtHM } from "@/lib/slots";
import { istParts } from "@/lib/time";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { NotFoundPanel } from "@/components/shared/not-found-panel";

const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { db } = await studentContext();
  const o = await getOutletDetail(db, id);
  return { title: o ? o.name : "Outlet not found" };
}

export default async function OutletPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ item?: string }> }) {
  const [{ id }, sp, ctx] = await Promise.all([params, searchParams, studentContext()]);
  const outlet = await getOutletDetail(ctx.db, id);
  if (!outlet) return <NotFoundPanel title="Outlet not found" body="It may have closed or moved. Browse every outlet taking orders on campus." href="/explore" cta="Explore outlets" />;
  const [qty, favs] = ctx.student
    ? await Promise.all([cartQuantities(ctx.db, ctx.student.id), favouriteIds(ctx.db, ctx.student.id)])
    : [{} as Record<string, number>, { outlets: [] as string[], items: [] as string[] }];
  const today = istParts(new Date()).isoDow;
  const canOrder = outlet.open.acceptingNow;
  const openItemId = sp.item && outlet.items.some((i) => i.id === sp.item) ? sp.item : null;

  return (
    <div className="space-y-5">
      <Link href="/explore" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <ArrowLeft className="size-4" /> All outlets
      </Link>

      <header className="relative overflow-hidden rounded-[var(--radius-card)] bg-ink-900 text-white shadow-lift">
        <FoodImage src={outlet.bannerUrl} alt="" rounded={false} priority className="absolute inset-0 h-full opacity-60" sizes="(max-width: 1152px) 100vw, 1152px" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/60 to-ink-900/10" />
        <div className="relative flex min-h-64 flex-col justify-end gap-3 p-5 sm:min-h-72 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
                outlet.open.tone === "open" ? "bg-leaf-600 text-white" : outlet.open.tone === "paused" ? "bg-amber-400 text-ink-900" : "bg-white/20 text-white",
              )}
            >
              <span className={cn("size-1.5 rounded-full", outlet.open.tone === "open" ? "animate-pulse-soft bg-white" : "bg-current")} />
              {outlet.open.label}
            </span>
            {outlet.isFeatured ? <span className="rounded-full bg-brand-500 px-2.5 py-1 text-xs font-bold">Campus favourite</span> : null}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">{outlet.name}</h1>
              {outlet.tagline ? <p className="mt-1 text-white/80">{outlet.tagline}</p> : null}
              <p className="mt-1 text-sm text-white/60">{outlet.cuisines.join(" · ")}</p>
            </div>
            {ctx.student ? <FavouriteOutletButton outletId={outlet.id} initial={favs.outlets.includes(outlet.id)} /> : null}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <Star className="size-4 fill-current text-amber-300" /> <b>{outlet.rating.toFixed(1)}</b> <span className="text-white/60">({outlet.ratingCount} ratings)</span>
            </span>
            <span className="inline-flex items-center gap-1.5"><Clock className="size-4" /> ~{outlet.prepMinutes} min prep</span>
            {outlet.locationName ? <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" /> {outlet.locationName}</span> : null}
            <span className="inline-flex items-center gap-1.5"><ShoppingBag className="size-4" /> {outlet.orders7d} orders this week</span>
          </div>
        </div>
      </header>

      {!canOrder ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">{outlet.open.label}. You can browse the menu, but ordering is paused.</p>
            {outlet.closureNote ? <p className="mt-0.5 text-amber-800">Note from the outlet: {outlet.closureNote}</p> : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 min-w-0 lg:order-1">
          {outlet.description ? <p className="mb-2 max-w-2xl text-sm text-ink-600">{outlet.description}</p> : null}
          <OutletMenu
            items={outlet.items}
            categories={outlet.categories}
            quantities={qty}
            favourites={favs.items}
            canOrder={canOrder}
            signedIn={Boolean(ctx.student)}
            openItemId={openItemId}
          />
        </div>

        <aside className="order-1 space-y-4 lg:order-2 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card">
            <h2 className="text-sm font-bold text-ink-900">Ways to get it</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-700">
              <li className={cn("flex items-start gap-2.5", !outlet.supportsPickup && "opacity-50")}>
                <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>
                  <b>Smart Slot pickup</b> {outlet.supportsPickup ? "" : "(not offered)"}
                  <span className="block text-xs text-ink-500">Slots every {outlet.slotInterval} min, up to {outlet.maxPerSlot} orders each, so the counter never jams.</span>
                </span>
              </li>
              <li className={cn("flex items-start gap-2.5", !outlet.supportsDelivery && "opacity-50")}>
                <Bike className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>
                  <b>Campus delivery</b> {outlet.supportsDelivery ? "" : "(not offered)"}
                  <span className="block text-xs text-ink-500">To hostels, blocks and departments. Fees are shown at checkout.</span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Wallet className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>
                  {outlet.minOrderValue > 0 ? <>Minimum order {inr(outlet.minOrderValue)}</> : "No minimum order"}
                  {outlet.packagingFee > 0 ? <span className="block text-xs text-ink-500">Packaging {inr(outlet.packagingFee)} per order</span> : null}
                  <span className="block text-xs text-ink-500">{outlet.acceptsCash ? "Cash at pickup accepted" : "Prepaid (simulated) only"}</span>
                </span>
              </li>
            </ul>
          </div>

          {outlet.offers.length ? (
            <div className="rounded-[var(--radius-card)] border border-brand-100 bg-brand-50/60 p-4">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-brand-800"><BadgePercent className="size-4" /> Offers</h2>
              <ul className="mt-2 space-y-2">
                {outlet.offers.slice(0, 4).map((o) => (
                  <li key={o.code} className="text-sm">
                    <span className="font-semibold text-ink-900">{o.title}</span>
                    <span className="ml-2 rounded-md border border-dashed border-brand-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-brand-700">{o.code}</span>
                    {o.description ? <p className="text-xs text-ink-500">{o.description}</p> : null}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-brand-800/70">Apply a code at checkout. Discounts are simulated in this prototype.</p>
            </div>
          ) : null}

          <details className="group rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-ink-900">
              Opening hours <span className="text-xs font-semibold text-brand-600 group-open:hidden">Show</span>
              <span className="hidden text-xs font-semibold text-brand-600 group-open:inline">Hide</span>
            </summary>
            <table className="mt-3 w-full text-sm">
              <tbody>
                {outlet.weekHours.map((h) => (
                  <tr key={h.day} className={cn(h.day === today && "font-semibold text-ink-900", h.day !== today && "text-ink-600")}>
                    <td className="py-1">{DAYS[h.day]}{h.day === today ? " (today)" : ""}</td>
                    <td className="py-1 text-right tabular">{h.isClosed ? "Closed" : `${fmtHM(h.opens)} – ${fmtHM(h.closes)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </aside>
      </div>
    </div>
  );
}
