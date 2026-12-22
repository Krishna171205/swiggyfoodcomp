import Link from "next/link";
import { ArrowRight, CalendarClock, ChefHat, Crown, QrCode } from "lucide-react";
import { inr } from "@/lib/money";
import { fmtDate } from "@/lib/time";

const STEPS = [
  { icon: CalendarClock, title: "Pick a slot", body: "Only times the kitchen can actually make are offered." },
  { icon: ChefHat, title: "The kitchen times it", body: "Your order is cooked to be ready at your slot, not before." },
  { icon: QrCode, title: "Scan and go", body: "Show your QR at the counter, or get it delivered to your hostel." },
];

export interface PassSummary {
  active: boolean;
  savedThisCycle: number;
  ordersThisCycle: number;
  subscription: { renews_at: Date } | null;
}

/** Membership-card Meal Pass (simulated billing) next to a three-step "how it works". */
export function MealPassBand({ pass, price, discountPct }: { pass: PassSummary | null; price: number; discountPct: number }) {
  return (
    <section className="reveal grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
      <Link
        href="/rewards"
        className="group relative isolate flex min-h-[260px] flex-col overflow-hidden rounded-[28px] bg-gradient-to-br from-ink-900 via-ink-900 to-[#33230f] p-6 text-white shadow-lift transition hover:-translate-y-0.5 sm:p-8"
      >
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgb(251_191_36/0.28),transparent)]" />
        <div aria-hidden className="bg-grain pointer-events-none absolute inset-0 opacity-[0.08] mix-blend-overlay" />
        <div className="relative flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
            <Crown className="size-4" aria-hidden /> Grabbit Meal Pass
          </span>
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/70 ring-1 ring-inset ring-white/15">Concept · simulated billing</span>
        </div>
        {pass?.active ? (
          <div className="relative mt-7">
            <p className="text-sm text-white/60">Saved this cycle</p>
            <p className="font-display text-5xl font-semibold tracking-tight text-amber-200 tabular">{inr(pass.savedThisCycle)}</p>
            <p className="mt-2 text-sm text-white/70">
              {pass.ordersThisCycle} order{pass.ordersThisCycle === 1 ? "" : "s"} this cycle{pass.subscription ? ` · renews ${fmtDate(pass.subscription.renews_at)}` : ""}
            </p>
          </div>
        ) : (
          <div className="relative mt-7">
            <p className="max-w-sm font-display text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">{discountPct}% off every order. No service fee.</p>
            <p className="mt-2 text-sm text-white/65">{inr(price)} a month. Cancel any time.</p>
          </div>
        )}
        <div className="relative mt-auto flex items-end justify-between pt-8">
          <span className="font-mono text-xs tracking-[0.32em] text-white/35">•••• MEMBER</span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-200 transition-all group-hover:gap-2">
            {pass?.active ? "See your savings" : "See the Meal Pass"} <ArrowRight className="size-4" aria-hidden />
          </span>
        </div>
      </Link>

      <div className="rounded-[28px] border border-sand-dark/60 bg-white p-6 shadow-card sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">How it works</p>
        <h3 className="mt-1 font-display text-[22px] font-semibold leading-tight tracking-tight text-ink-900">Skip the counter queue in three steps</h3>
        <ol className="mt-5 space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                <s.icon className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block font-semibold text-ink-900">
                  {i + 1}. {s.title}
                </span>
                <span className="text-sm text-ink-500">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
