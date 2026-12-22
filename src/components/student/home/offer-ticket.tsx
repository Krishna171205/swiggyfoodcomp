import { inr } from "@/lib/money";
import { CopyCode } from "./copy-code";

export interface PromoTicket {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discount_type: string;
  discount_value: number;
  max_discount: number | null;
  min_order_value: number;
  outlet_name: string | null;
}

/** Coupon-style offer: value stub, perforation with notches, details and a copy-code chip. */
export function OfferTicket({ promo }: { promo: PromoTicket }) {
  const pct = promo.discount_type === "percent";
  return (
    <div className="relative flex h-full min-h-[148px] overflow-hidden rounded-[22px] bg-white shadow-card ring-1 ring-inset ring-sand-dark/70">
      <div className="relative flex w-[104px] shrink-0 flex-col items-center justify-center bg-gradient-to-br from-brand-500 to-brand-700 px-2 text-center text-white">
        <div aria-hidden className="bg-grain absolute inset-0 opacity-25 mix-blend-overlay" />
        <span className="relative font-display text-[30px] font-semibold leading-none tracking-tight tabular">{pct ? `${promo.discount_value}%` : inr(promo.discount_value)}</span>
        <span className="relative mt-1 text-[11px] font-bold uppercase tracking-[0.2em] text-white/85">off</span>
        {pct && promo.max_discount ? <span className="relative mt-2 text-[10px] font-medium text-white/75">up to {inr(promo.max_discount)}</span> : null}
      </div>
      <div aria-hidden className="relative border-l-2 border-dashed border-sand-dark">
        <span className="absolute -left-[11px] -top-[11px] size-5 rounded-full bg-cream ring-1 ring-sand-dark/70" />
        <span className="absolute -bottom-[11px] -left-[11px] size-5 rounded-full bg-cream ring-1 ring-sand-dark/70" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <p className="line-clamp-1 font-display text-base font-semibold leading-snug text-ink-900">{promo.title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-500">{promo.description ?? (promo.outlet_name ? `At ${promo.outlet_name}` : "All campus outlets")}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <CopyCode code={promo.code} />
          <span className="whitespace-nowrap text-[11px] text-ink-400">{promo.min_order_value > 0 ? `Min ${inr(promo.min_order_value)}` : "No minimum"}</span>
        </div>
      </div>
    </div>
  );
}
