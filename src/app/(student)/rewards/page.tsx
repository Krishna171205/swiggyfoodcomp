import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Coins, Crown, Percent, ReceiptText, Sparkles, Zap, FlaskConical } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { mealPassStatus, rewardsLedger } from "@/server/services/student";
import { getSettings } from "@/server/services/platform";
import { CancelMealPass, JoinMealPass } from "@/components/student/meal-pass-actions";
import { buttonClass } from "@/components/ui/button";
import { inr } from "@/lib/money";
import { fmtDate } from "@/lib/time";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Meal Pass & rewards" };

export default async function RewardsPage() {
  const ctx = await studentContext();
  const settings = await getSettings(ctx.db);
  const [pass, ledger] = ctx.student ? await Promise.all([mealPassStatus(ctx.db, ctx.student.id), rewardsLedger(ctx.db, ctx.student.id)]) : [null, null];
  const price = pass?.price ?? settings.meal_pass_price;
  const pct = pass?.discountPct ?? settings.meal_pass_discount_pct;
  const cap = pass?.maxDiscount ?? settings.meal_pass_max_discount;
  const fee = pass?.serviceFee ?? settings.default_service_fee;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-ink-900 p-6 text-white shadow-lift sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="relative">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
            <FlaskConical className="size-3.5" /> Concept feature · simulated billing
          </p>
          <h1 className="mt-3 flex items-center gap-2 font-display text-3xl font-semibold sm:text-4xl">
            <Crown className="size-8 text-amber-300" /> Campus Meal Pass
          </h1>
          <p className="mt-2 max-w-xl text-white/75">One flat monthly pass for students who eat on campus every day: a discount on every order and no platform fee.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Perk icon={<Percent />} title={`${pct}% off every order`} body={`Up to ${inr(cap)} per order, on top of outlet offers.`} />
            <Perk icon={<ReceiptText />} title="No platform fee" body={`Skip the ${inr(fee)} fee on each order.`} />
            <Perk icon={<Zap />} title="Works with Smart Slots" body="Pickup and campus delivery." />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {pass?.active ? (
              <>
                <span className="rounded-xl bg-leaf-600 px-3 py-2 text-sm font-semibold">Active until {fmtDate(pass.subscription!.renews_at)}</span>
                <CancelMealPass />
              </>
            ) : ctx.student ? (
              <JoinMealPass price={price} signedIn />
            ) : (
              <Link href="/login?next=/rewards" className={buttonClass("primary", "lg")}>Sign in to try it</Link>
            )}
            <span className="text-sm text-white/60">{inr(price)}/month (concept price, simulated)</span>
          </div>
        </div>
      </section>

      {pass?.active ? (
        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <p className="text-sm text-ink-500">Saved this cycle</p>
            <p className="font-display text-3xl font-semibold text-leaf-700">{inr(pass.savedThisCycle)}</p>
            <p className="text-xs text-ink-500">From {pass.ordersThisCycle} Meal Pass order{pass.ordersThisCycle === 1 ? "" : "s"}: discounts plus skipped platform fees.</p>
          </div>
          <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
            <p className="text-sm text-ink-500">Break-even</p>
            <p className="font-display text-3xl font-semibold">{pass.savedThisCycle >= price ? "Reached" : inr(price - pass.savedThisCycle) + " to go"}</p>
            <p className="text-xs text-ink-500">Compared with the {inr(price)} simulated pass price.</p>
          </div>
        </section>
      ) : null}

      <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card sm:p-6">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Coins className="size-5 text-amber-500" /> Grabbit coins</h2>
            <p className="text-sm text-ink-500">
              Earn {settings.rewards_earn_pct} coins per ₹100 of food on completed orders. Use them for up to {settings.rewards_max_redeem_pct}% of a food bill at checkout (1 coin = ₹1, demo).
            </p>
          </div>
          {ledger ? (
            <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-amber-50 to-brand-50 px-4 py-3 ring-1 ring-amber-200/70 sm:min-w-56">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-amber-400 text-ink-900 shadow-sm"><Coins className="size-5" aria-hidden /></span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">Balance</p>
                <p className="font-display text-3xl font-semibold leading-none tabular">{ledger.balance}</p>
                <p className="mt-1 text-xs text-ink-500">{ledger.earned} earned · {ledger.redeemed} used</p>
              </div>
            </div>
          ) : null}
        </div>
        {ledger ? (
          ledger.rows.length ? (
            <>
              <h3 className="mt-5 text-xs font-bold uppercase tracking-wide text-ink-400">Recent activity</h3>
              <CoinRows rows={ledger.rows.slice(0, 6)} />
              {ledger.rows.length > 6 ? (
                <details className="group">
                  <summary className="mt-1 flex cursor-pointer list-none items-center gap-1 rounded-lg py-2 text-sm font-semibold text-brand-600 hover:text-brand-700 [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Show all {ledger.rows.length} entries</span>
                    <span className="hidden group-open:inline">Show fewer</span>
                    <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <CoinRows rows={ledger.rows.slice(6)} />
                </details>
              ) : null}
            </>
          ) : (
            <p className="mt-4 text-sm text-ink-500">No coin activity yet. Complete an order to start earning.</p>
          )
        ) : (
          <p className="mt-4 text-sm text-ink-500"><Link href="/login?next=/rewards" className="font-semibold text-brand-600">Sign in</Link> to see your coins.</p>
        )}
      </section>

      <p className="flex items-start gap-2 text-xs text-ink-400">
        <Sparkles className="mt-0.5 size-3.5 shrink-0" /> Meal Pass and coins are concept features for this Swiggy Innovation Challenge prototype. Prices are configurable by admins and nothing is billed.
      </p>
    </div>
  );
}

function Perk({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.07] p-4">
      <span className="text-amber-300 [&_svg]:size-5">{icon}</span>
      <p className="mt-2 font-semibold">{title}</p>
      <p className="text-xs text-white/60">{body}</p>
    </div>
  );
}

function CoinRows({ rows }: { rows: { id: string; description: string; created_at: Date; order_id: string | null; coins: number }[] }) {
  return (
    <ul className="divide-y divide-sand text-sm">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
          <span className="min-w-0">
            <span className="block truncate text-ink-800">{r.description}</span>
            <span className="text-xs text-ink-400">
              {fmtDate(r.created_at)}
              {r.order_id ? <> · <Link className="font-semibold text-brand-600 hover:underline" href={`/orders/${r.order_id}`}>view order</Link></> : null}
            </span>
          </span>
          <span className={cn("shrink-0 rounded-lg px-2 py-0.5 text-sm font-semibold tabular", r.coins >= 0 ? "bg-leaf-50 text-leaf-700" : "bg-ink-50 text-ink-600")}>{r.coins >= 0 ? `+${r.coins}` : r.coins}</span>
        </li>
      ))}
    </ul>
  );
}
