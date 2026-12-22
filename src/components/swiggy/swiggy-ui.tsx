import Link from "next/link";
import { Bike, Clock, ExternalLink, Link2, PlugZap, ShieldCheck, Star, Store, UtensilsCrossed } from "lucide-react";
import type { SwiggyDish, SwiggyRestaurant, SwiggyTrackedOrder } from "@/server/integrations/swiggy";
import type { SwiggyStatus } from "@/server/integrations/swiggy";
import { inr } from "@/lib/money";
import { fmtDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { DisconnectSwiggyButton } from "./disconnect-button";

/**
 * Attribution Swiggy's brand guidelines require on every Swiggy-sourced view.
 * Text only: the official square logo must come from Swiggy's brand kit once
 * access is approved; this app does not redraw it.
 */
export function PoweredBySwiggy({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold", tone === "dark" ? "text-white/70" : "text-ink-500", className)}>
      <PlugZap className="size-3.5" aria-hidden /> Powered by Swiggy
    </span>
  );
}

/** Explains a `?swiggy=` result from the OAuth callback. */
export function swiggyNotice(state?: string, reason?: string): { tone: "ok" | "error"; text: string } | null {
  if (state === "connected") return { tone: "ok", text: "Swiggy connected. You can now see restaurants near campus and track your Swiggy orders here." };
  if (state !== "error") return null;
  const text: Record<string, string> = {
    denied: "Swiggy sign-in was cancelled. Nothing was connected.",
    expired: "That Swiggy sign-in took too long or was already used. Please try again.",
    session: "Please sign in to Grabbit as the same student, then connect Swiggy again.",
    state: "The Swiggy sign-in response didn't match this request, so it was ignored. Please try again.",
    swiggy: "Swiggy couldn't complete the sign-in. If this app's redirect address isn't allowlisted by Swiggy yet, connection is limited to localhost.",
    exchange: "Swiggy didn't issue a sign-in token. Please try again.",
    unavailable: "Swiggy's sign-in service couldn't be reached. Check your connection and try again.",
  };
  return { tone: "error", text: text[reason ?? ""] ?? "Swiggy couldn't be connected. Please try again." };
}

export function SwiggyNotice({ state, reason }: { state?: string; reason?: string }) {
  const n = swiggyNotice(state, reason);
  if (!n) return null;
  return <div role="status" className={cn("rounded-2xl px-4 py-3 text-sm", n.tone === "ok" ? "bg-leaf-50 text-leaf-700" : "bg-amber-50 text-amber-800")}>{n.text}</div>;
}

export const connectHref = (back: string) => `/api/integrations/swiggy/connect?next=${encodeURIComponent(back)}`;

/** Link / unlink the student's Swiggy account. Used on Profile and the Beyond campus page. */
export function SwiggyConnectPanel({ status, back, className }: { status: SwiggyStatus; back: string; className?: string }) {
  if (!status.enabled) {
    return <p className={cn("text-sm text-ink-500", className)}>The Swiggy integration is switched off on this server.</p>;
  }
  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-ink-900 text-white"><Link2 className="size-5" aria-hidden /></span>
          <div>
            <p className="font-semibold text-ink-900">Swiggy account</p>
            <p className="text-xs text-ink-500">{status.connected ? `Connected${status.connectedAt ? ` since ${fmtDate(status.connectedAt)}` : ""}` : "Not connected"}</p>
          </div>
        </div>
        {status.connected ? (
          <DisconnectSwiggyButton />
        ) : (
          // A plain link: this route redirects to Swiggy's own sign-in page.
          <a href={connectHref(back)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white transition hover:bg-ink-800">
            Connect Swiggy
          </a>
        )}
      </div>
      <ul className="space-y-1.5 text-xs text-ink-500">
        <li className="flex gap-2"><ShieldCheck className="size-4 shrink-0 text-leaf-600" aria-hidden /> Read-only. Grabbit can search restaurants and menus and show your active Swiggy orders. It never edits your Swiggy cart, places orders or takes payments.</li>
        <li className="flex gap-2"><ShieldCheck className="size-4 shrink-0 text-leaf-600" aria-hidden /> You sign in on Swiggy&apos;s own page. Grabbit never sees your phone number or OTP, and stores only an encrypted access token you can remove here.</li>
      </ul>
      <PoweredBySwiggy />
    </div>
  );
}

export function SwiggyRestaurantCard({ r }: { r: SwiggyRestaurant }) {
  const closed = r.status && r.status !== "OPEN";
  return (
    <Link
      href={`/swiggy/restaurants/${encodeURIComponent(r.id)}`}
      className="group flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-sand">
        {r.imageUrl ? (
          // Swiggy-hosted image (host not fixed in Swiggy's docs), so a plain img rather than next/image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className={cn("size-full object-cover transition duration-500 group-hover:scale-[1.04]", closed && "grayscale")} />
        ) : (
          <div className="grid size-full place-items-center text-ink-300"><Store className="size-8" aria-hidden /></div>
        )}
        {r.offer ? <span className="absolute left-2 top-2 max-w-[80%] truncate rounded-lg bg-ink-900/85 px-2 py-1 text-[11px] font-bold text-white">{r.offer}</span> : null}
        {closed ? <span className="absolute inset-x-0 bottom-0 bg-ink-900/70 py-1 text-center text-[11px] font-semibold text-white">{r.status === "CLOSED" ? (r.nextOpenTime ? `Closed · opens ${r.nextOpenTime}` : "Closed now") : "Unavailable"}</span> : null}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 font-semibold text-ink-900">{r.name}</h3>
          {r.rating ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-leaf-600 px-1.5 py-0.5 text-[11px] font-bold text-white" aria-label={`Rated ${r.rating.toFixed(1)}`}>
              <Star className="size-3 fill-white" aria-hidden /> {r.rating.toFixed(1)}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-ink-500">{r.cuisines.join(", ") || "Restaurant"}</p>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2.5 text-[11px] font-medium text-ink-500">
          {r.etaRange || r.etaMinutes ? (
            <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden /> {r.etaRange ?? `${r.etaMinutes} min`}</span>
          ) : null}
          {r.distanceKm !== null ? <span className="inline-flex items-center gap-1"><Bike className="size-3.5" aria-hidden /> {r.distanceKm.toFixed(1)} km</span> : null}
          {r.costForTwo ? <span>{r.costForTwo}</span> : null}
        </div>
      </div>
    </Link>
  );
}

export function SwiggyDishRow({ d }: { d: SwiggyDish }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {d.isVeg !== null ? <span className={cn("grid size-3.5 shrink-0 place-items-center rounded-[3px] border", d.isVeg ? "border-leaf-600" : "border-red-600")} aria-label={d.isVeg ? "Veg" : "Non-veg"}><span className={cn("size-1.5 rounded-full", d.isVeg ? "bg-leaf-600" : "bg-red-600")} /></span> : null}
          <p className="truncate text-sm font-semibold text-ink-900">{d.name}</p>
          {d.bestseller ? <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-bold uppercase text-amber-800">Bestseller</span> : null}
        </div>
        {d.description ? <p className="mt-0.5 line-clamp-2 text-xs text-ink-500">{d.description}</p> : null}
        <p className="mt-1 text-sm font-semibold text-ink-900">{d.price !== null ? inr(d.price) : "Price on Swiggy"}{d.inStock === false ? <span className="ml-2 text-xs font-medium text-ink-400">Out of stock</span> : null}</p>
      </div>
      {d.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-xl object-cover" />
      ) : null}
    </li>
  );
}

export function SwiggyOrderList({ orders }: { orders: SwiggyTrackedOrder[] }) {
  return (
    <ul className="space-y-2">
      {orders.map((o) => (
        <li key={o.orderId} className="rounded-2xl bg-ink-900 p-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Swiggy order · {o.orderId}</p>
              <p className="truncate font-display text-base font-semibold">{o.title}</p>
              {o.subtitle || o.eta ? <p className="truncate text-xs text-white/70">{[o.subtitle, o.eta].filter(Boolean).join(" · ")}</p> : null}
            </div>
            <a href={o.trackUrl} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/20">
              Track on Swiggy <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>
          {o.progress !== null ? (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, Math.max(4, o.progress))}%` }} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function SwiggyGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      <span className="sr-only" role="status">Loading restaurants from Swiggy…</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white">
          <div className="aspect-[16/9] animate-pulse bg-sand" />
          <div className="space-y-2 p-3.5">
            <div className="h-4 w-2/3 animate-pulse rounded bg-sand" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-sand" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SwiggyEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-sand-dark bg-white/60 px-6 py-10 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600"><UtensilsCrossed className="size-6" aria-hidden /></div>
      <p className="font-semibold text-ink-900">{title}</p>
      <p className="mt-1 max-w-md text-sm text-ink-500">{body}</p>
    </div>
  );
}
