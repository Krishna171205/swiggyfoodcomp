import type { Metadata } from "next";
import Link from "next/link";
import { Flame, Database, BadgePercent, Sunrise, Sun, Cookie, Moon, MoonStar } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { cuisinesByMeal, popularNow } from "@/server/services/analytics";
import { activePromotions } from "@/server/services/catalog";
import { activePolls } from "@/server/services/student";
import { PollCard } from "@/components/student/poll-card";
import { FoodImage } from "@/components/shared/food-image";
import { EmptyState } from "@/components/ui/empty-state";
import { foodCategoryLabel } from "@/lib/constants";
import { mealOfDay } from "@/lib/time";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Campus Cravings" };

const MEALS = [
  { key: "Breakfast", icon: Sunrise, hours: "5–11 AM" },
  { key: "Lunch", icon: Sun, hours: "11 AM–3 PM" },
  { key: "Snacks", icon: Cookie, hours: "3–7 PM" },
  { key: "Dinner", icon: Moon, hours: "7–11 PM" },
  { key: "Late night", icon: MoonStar, hours: "11 PM–5 AM" },
] as const;

const NOW_MEAL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", snacks: "Snacks", dinner: "Dinner", late_night: "Late night" };

export default async function CravingsPage() {
  const ctx = await studentContext();
  if (!ctx.campus) return null;
  const [popular, byMeal, polls, promos] = await Promise.all([
    popularNow(ctx.db, ctx.campus.id),
    cuisinesByMeal(ctx.db, ctx.campus.id),
    activePolls(ctx.db, ctx.campus.id, ctx.student?.id ?? null),
    activePromotions(ctx.db, ctx.campus.id),
  ]);
  const current = NOW_MEAL[mealOfDay()];
  const maxPopular = Math.max(1, ...popular.map((p) => p.qty));

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold text-brand-600">{ctx.campus.name}</p>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Campus Cravings</h1>
        <p className="mt-1 max-w-2xl text-ink-600">What {ctx.campus.short_name} is eating right now, what each part of the day looks like, and polls that tell outlets what to cook next.</p>
        <p className="mt-3 inline-flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-xs text-ink-500 shadow-card">
          <Database className="mt-0.5 size-3.5 shrink-0 text-ink-400" />
          Trends are computed live from orders in this prototype&apos;s database over the last 30 days. That includes seeded demo history, so treat them as illustrative, not real DTU data.
        </p>
      </header>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold"><Flame className="size-5 text-brand-500" /> Popular around this hour</h2>
        {popular.length ? (
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {popular.map((p, i) => (
              <li key={p.menu_item_id}>
                <Link href={`/outlets/${p.slug}?item=${p.menu_item_id}`} className="group flex items-center gap-3 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-3 shadow-card transition hover:shadow-lift">
                  <span className="relative">
                    <FoodImage src={p.image_url} alt={p.name} className="size-16 rounded-xl" sizes="64px" />
                    <span className="absolute -left-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink-900 text-xs font-bold text-white">{i + 1}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink-900">{p.name}</span>
                    <span className="block truncate text-xs text-ink-500">{p.outlet}</span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sand">
                      <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(p.qty / maxPopular) * 100}%` }} />
                    </span>
                    <span className="mt-0.5 block text-[11px] text-ink-400">{p.qty} ordered at this time of day</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState title="Quiet hour" body="No orders around this time in the last 30 days yet. Check back at lunch." />
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-semibold">What campus eats, by time of day</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {MEALS.map((m) => {
            const rows = byMeal.filter((r) => r.meal === m.key).slice(0, 4);
            const total = byMeal.filter((r) => r.meal === m.key).reduce((s, r) => s + r.qty, 0);
            const isNow = current === m.key;
            return (
              <div key={m.key} className={cn("rounded-[var(--radius-card)] border bg-white p-4 shadow-card", isNow ? "border-brand-400 ring-2 ring-brand-100" : "border-sand-dark/60")}>
                <p className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-ink-900"><m.icon className="size-4 text-brand-600" /> {m.key}</span>
                  {isNow ? <span className="rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Now</span> : null}
                </p>
                <p className="text-[11px] text-ink-400">{m.hours} · {total} items</p>
                {rows.length ? (
                  <ul className="mt-3 space-y-2">
                    {rows.map((r) => (
                      <li key={r.category} className="text-xs">
                        <span className="flex justify-between text-ink-700">
                          <Link href={`/search?category=${r.category}`} className="hover:text-brand-700">{foodCategoryLabel(r.category)}</Link>
                          <span className="tabular text-ink-500">{Math.round((r.qty / total) * 100)}%</span>
                        </span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-sand">
                          <span className="block h-full rounded-full bg-leaf-500" style={{ width: `${(r.qty / total) * 100}%` }} />
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-ink-400">No orders yet.</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {polls.length ? (
          polls.map((p) => <PollCard key={p.id} poll={p} signedIn={Boolean(ctx.student)} />)
        ) : (
          <EmptyState title="No open polls" body="The campus team hasn't posted a poll this week." />
        )}
      </section>

      {promos.length ? (
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold"><BadgePercent className="size-5 text-brand-500" /> Offers on campus</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {promos.map((p) => (
              <div key={p.id} className="rounded-[var(--radius-card)] border border-dashed border-brand-300 bg-brand-50/60 p-4">
                <p className="font-semibold text-ink-900">{p.title}</p>
                <p className="text-xs text-ink-600">{p.description}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-white px-1.5 py-0.5 font-mono font-bold text-brand-700">{p.code}</span>
                  {p.min_order_value > 0 ? <span className="text-ink-500">Min {inr(p.min_order_value)}</span> : null}
                  {p.outlet_slug ? <Link href={`/outlets/${p.outlet_slug}`} className="font-semibold text-brand-600">{p.outlet_name} →</Link> : <span className="text-ink-500">All outlets</span>}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
