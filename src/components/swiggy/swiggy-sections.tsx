import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { searchSwiggyRestaurants, swiggyActiveOrders, swiggyErrorMessage } from "@/server/integrations/swiggy";
import { SwiggyEmpty, SwiggyOrderList, SwiggyRestaurantCard, connectHref } from "./swiggy-ui";

/**
 * Async server components that call Swiggy's MCP. Each page wraps them in
 * <Suspense>, so Grabbit's own content renders first and a slow or failing
 * Swiggy call never blocks or breaks the page.
 */
function Problem({ error, back }: { error: unknown; back: string }) {
  const { message, reconnect } = swiggyErrorMessage(error);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
      <span>{message}</span>
      {reconnect ? (
        <a href={connectHref(back)} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">
          <RefreshCw className="size-3.5" aria-hidden /> Reconnect Swiggy
        </a>
      ) : null}
    </div>
  );
}

export async function SwiggyRestaurantResults({ userId, campusCode, query, limit, back, moreHref }: { userId: string; campusCode: string | null; query: string; limit?: number; back: string; moreHref?: string }) {
  let data: Awaited<ReturnType<typeof searchSwiggyRestaurants>>;
  try {
    data = await searchSwiggyRestaurants(userId, campusCode, query);
  } catch (e) {
    return <Problem error={e} back={back} />;
  }
  const list = limit ? data.restaurants.slice(0, limit) : data.restaurants;
  if (!list.length) return <SwiggyEmpty title={`No Swiggy restaurants for “${query}” near campus`} body="Try a cuisine or a dish name, like biryani, pizza or momos." />;
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((r) => (
          <SwiggyRestaurantCard key={r.id} r={r} />
        ))}
      </div>
      {moreHref && data.restaurants.length > list.length ? (
        <Link href={moreHref} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
          See all {data.restaurants.length} on Beyond campus <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

export async function SwiggyActiveOrders({ userId, back, hideWhenEmpty = false }: { userId: string; back: string; hideWhenEmpty?: boolean }) {
  let orders: Awaited<ReturnType<typeof swiggyActiveOrders>>;
  try {
    orders = await swiggyActiveOrders(userId);
  } catch (e) {
    return hideWhenEmpty ? null : <Problem error={e} back={back} />;
  }
  if (!orders.length) return hideWhenEmpty ? null : <p className="rounded-2xl bg-white px-4 py-3 text-sm text-ink-500 ring-1 ring-sand-dark/60">No active Swiggy orders right now.</p>;
  return <SwiggyOrderList orders={orders} />;
}
