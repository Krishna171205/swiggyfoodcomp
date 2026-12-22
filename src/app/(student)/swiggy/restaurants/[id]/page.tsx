import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock, Info, Star, Store } from "lucide-react";
import { requireActor } from "@/server/auth/session";
import { studentContext } from "@/server/student-context";
import { swiggyErrorMessage, swiggyRestaurantMenu, swiggyStatus, type SwiggyMenu } from "@/server/integrations/swiggy";
import { PoweredBySwiggy, SwiggyConnectPanel, SwiggyDishRow, SwiggyEmpty, connectHref } from "@/components/swiggy/swiggy-ui";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Swiggy restaurant" };

/** A Swiggy restaurant's menu via get_restaurant_menu. Read-only: ordering stays in the Swiggy app. */
export default async function SwiggyRestaurantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const actor = await requireActor(["student"], "/swiggy");
  const [{ campus }, status] = await Promise.all([studentContext(), swiggyStatus(actor.id)]);
  const page = Math.min(50, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const back = (
    <Link href="/swiggy" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
      <ArrowLeft className="size-4" aria-hidden /> Beyond campus
    </Link>
  );

  if (!status.connected) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        {back}
        <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <SwiggyConnectPanel status={status} back="/swiggy" />
        </section>
      </div>
    );
  }

  let menu: SwiggyMenu;
  try {
    menu = await swiggyRestaurantMenu(actor.id, campus?.code ?? null, id, page);
  } catch (e) {
    const { message, reconnect } = swiggyErrorMessage(e);
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        {back}
        <SwiggyEmpty title="This menu couldn't be loaded" body={message} />
        {reconnect ? <a href={connectHref("/swiggy")} className={buttonClass("dark")}>Reconnect Swiggy</a> : null}
      </div>
    );
  }

  const r = menu.restaurant;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {back}
      <header className="overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card">
        {r.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.imageUrl} alt="" referrerPolicy="no-referrer" className="aspect-[3/1] w-full object-cover" />
        ) : (
          <div className="grid aspect-[4/1] place-items-center bg-sand text-ink-300"><Store className="size-8" aria-hidden /></div>
        )}
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{r.name}</h1>
              <p className="mt-0.5 text-sm text-ink-500">{[r.cuisines.join(", "), r.area].filter(Boolean).join(" · ")}</p>
            </div>
            {r.rating ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-leaf-600 px-2 py-1 text-sm font-bold text-white">
                <Star className="size-3.5 fill-white" aria-hidden /> {r.rating.toFixed(1)}
              </span>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
            {r.eta ? <span className="inline-flex items-center gap-1"><Clock className="size-4" aria-hidden /> {r.eta}</span> : null}
            {r.costForTwo ? <span>{r.costForTwo}</span> : null}
            {r.ratingText ? <span>{r.ratingText}</span> : null}
            {r.isOpen === false ? <span className="font-semibold text-red-700">Closed now</span> : null}
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-cream px-3 py-2.5 text-xs text-ink-600">
            <Info className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
            <span>Menus are read-only in Grabbit. To order from this restaurant, use the Swiggy app. Grabbit&apos;s checkout is only for campus outlets.</span>
          </div>
          <PoweredBySwiggy className="mt-3" />
        </div>
      </header>

      {menu.categories.length ? (
        menu.categories.map((c, i) => (
          <section key={`${c.title}-${i}`} className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white px-5 py-2 shadow-card">
            <h2 className="pt-3 font-display text-lg font-semibold">
              {c.title} {c.totalItems ? <span className="text-sm font-normal text-ink-400">({c.totalItems})</span> : null}
            </h2>
            <ul className="divide-y divide-sand">
              {c.items.map((d, n) => (
                <SwiggyDishRow key={`${d.id ?? d.name}-${n}`} d={d} />
              ))}
            </ul>
            {c.hasMore ? <p className="pb-3 text-xs text-ink-400">More dishes in this section on Swiggy.</p> : null}
          </section>
        ))
      ) : (
        <SwiggyEmpty title="No menu sections returned" body="Swiggy didn't return a menu for this restaurant at the campus location." />
      )}

      <nav className="flex items-center justify-between gap-3">
        {page > 1 ? <Link href={`?page=${page - 1}`} className={buttonClass("outline")}>Previous sections</Link> : <span />}
        {menu.hasMore ? <Link href={`?page=${page + 1}`} className={buttonClass("outline")}>More sections</Link> : null}
      </nav>
    </div>
  );
}
