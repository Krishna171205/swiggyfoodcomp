import Link from "next/link";
import { ArrowRight, Store } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { activePromotions, listItems, listOutlets, recentlyOrdered, recommendedItems, showcaseDishes } from "@/server/services/catalog";
import { activeStudentOrders } from "@/server/services/orders";
import { cartQuantities } from "@/server/services/cart";
import { mealPassStatus } from "@/server/services/student";
import { getSettings } from "@/server/services/platform";
import { swiggyStatus } from "@/server/integrations/swiggy";
import { EmptyState } from "@/components/ui/empty-state";
import { FoodImage } from "@/components/shared/food-image";
import { OutletCard } from "@/components/student/outlet-card";
import { ItemTile } from "@/components/student/item-tile";
import { Carousel } from "@/components/student/carousel";
import { HomeHero, HERO_IMAGES, type HeroStats } from "@/components/student/home/home-hero";
import { SectionHeader } from "@/components/student/home/section-header";
import { OfferTicket } from "@/components/student/home/offer-ticket";
import { OutletSpotlight } from "@/components/student/home/outlet-spotlight";
import { MealPassBand } from "@/components/student/home/meal-pass-band";
import { PoweredBySwiggy } from "@/components/swiggy/swiggy-ui";
import { FOOD_CATEGORIES } from "@/lib/constants";
import { greeting } from "@/lib/time";
import { inr } from "@/lib/money";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ welcome?: string; denied?: string }> }) {
  const sp = await searchParams;
  const ctx = await studentContext();
  if (!ctx.campus) return <EmptyState title="No campus is live yet" body="An admin needs to add a campus before outlets appear." />;
  const { db: q, campus, student } = ctx;
  const [outlets, rec, best, budget, fast, combos, promos, active, recent, qty, pass, settings, dishes, swiggy] = await Promise.all([
    listOutlets(q, campus.id),
    recommendedItems(q, campus.id, student?.id ?? null),
    listItems(q, campus.id, { tag: "bestseller", availableOnly: true, limit: 12 }),
    listItems(q, campus.id, { maxPrice: 120, availableOnly: true, sort: "popularity", limit: 12 }),
    listItems(q, campus.id, { maxPrep: 8, availableOnly: true, sort: "prep", limit: 12 }),
    listItems(q, campus.id, { tag: "combo", availableOnly: true, limit: 10 }),
    activePromotions(q, campus.id),
    student ? activeStudentOrders(q, student.id) : Promise.resolve([]),
    student ? recentlyOrdered(q, student.id, campus.id) : Promise.resolve([]),
    student ? cartQuantities(q, student.id) : Promise.resolve({} as Record<string, number>),
    student ? mealPassStatus(q, student.id) : Promise.resolve(null),
    getSettings(q),
    showcaseDishes(q, campus.id, HERO_IMAGES),
    swiggyStatus(student?.id ?? null),
  ]);
  const popular = [...outlets].sort((a, b) => Number(b.open.acceptingNow) - Number(a.open.acceptingNow) || b.orders7d - a.orders7d);
  const spotlight = popular[0] ?? null;
  const spotlightDishes = spotlight ? await listItems(q, campus.id, { outletIds: [spotlight.id], availableOnly: true, sort: "popularity", limit: 3 }) : [];
  const rated = outlets.filter((o) => o.rating && o.ratingCount);
  const ratingWeight = rated.reduce((s, o) => s + o.ratingCount, 0);
  const stats: HeroStats = {
    open: outlets.filter((o) => o.open.acceptingNow).length,
    total: outlets.length,
    fastestMinutes: fast.find((i) => i.outletOpen)?.prepMinutes ?? null,
    ordersThisWeek: outlets.reduce((s, o) => s + o.orders7d, 0),
    avgRating: ratingWeight ? rated.reduce((s, o) => s + (o.rating ?? 0) * o.ratingCount, 0) / ratingWeight : null,
  };
  const firstName = student?.fullName.split(" ")[0];

  return (
    <div className="min-w-0 space-y-12 sm:space-y-14">
      {sp.welcome || sp.denied ? (
        <div className="space-y-3">
          {sp.welcome ? <div className="rounded-2xl bg-leaf-50 px-4 py-3 text-sm text-leaf-700">Welcome aboard! 50 Grabbit coins have been added to your account.</div> : null}
          {sp.denied ? <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">That page belongs to another role, so we brought you here.</div> : null}
        </div>
      ) : null}

      <HomeHero
        greetingText={`${greeting()}${firstName ? `, ${firstName}` : ""}`}
        campusName={campus.short_name}
        signedIn={Boolean(student)}
        stats={stats}
        dishes={dishes}
        suggestions={best.slice(0, 6).map((i) => i.name)}
        active={active}
      />

      {promos.length ? (
        <section className="reveal">
          <SectionHeader eyebrow="Offers" title="Deals worth walking for" subtitle="Copy a code and apply it at checkout. Every code is checked on the server." />
          <Carousel itemClass="w-[300px] sm:w-[360px]">
            {promos.map((p) => (
              <OfferTicket key={p.id} promo={p} />
            ))}
          </Carousel>
        </section>
      ) : null}

      <section className="reveal">
        <SectionHeader eyebrow="Explore" title="What are you craving?" />
        <div className="scrollbar-none -mx-4 grid auto-cols-[80px] grid-flow-col gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid-flow-row lg:grid-cols-10 lg:px-0">
          {FOOD_CATEGORIES.map((c) => (
            <Link key={c.id} href={`/search?category=${c.id}`} className="group flex flex-col items-center gap-2 text-center">
              <span className="rounded-full bg-white p-1 shadow-card ring-1 ring-sand-dark/60 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-lift group-hover:ring-brand-200">
                <FoodImage src={c.image} alt="" className="size-[68px] rounded-full" sizes="72px" />
              </span>
              <span className="text-xs font-semibold text-ink-700 group-hover:text-ink-900">{c.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {rec.items.length ? (
        <section className="reveal">
          <SectionHeader eyebrow="For you" title={rec.label} subtitle={rec.reason} />
          <Carousel>{rec.items.map((i) => <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} />)}</Carousel>
        </section>
      ) : null}

      {spotlight ? <OutletSpotlight outlet={spotlight} dishes={spotlightDishes} /> : null}

      {popular.length > 1 ? (
        <section className="reveal">
          <SectionHeader eyebrow="On campus" title="Popular right now" subtitle={`${outlets.length} outlets at ${campus.short_name}`} href="/explore" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popular.slice(1, 7).map((o) => (
              <OutletCard key={o.id} outlet={o} />
            ))}
          </div>
        </section>
      ) : null}

      <MealPassBand pass={pass} price={settings.meal_pass_price} discountPct={settings.meal_pass_discount_pct} />

      {recent.length ? (
        <section className="reveal">
          <SectionHeader eyebrow="Again?" title="Order again" subtitle="From your recent orders" />
          <Carousel>{recent.map((i) => <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} />)}</Carousel>
        </section>
      ) : null}

      {best.length ? (
        <section className="reveal">
          <SectionHeader eyebrow="Loved on campus" title="Campus best sellers" href="/search?tag=bestseller" cta="More" />
          <Carousel>{best.map((i) => <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} />)}</Carousel>
        </section>
      ) : null}

      <div className="grid gap-12 lg:grid-cols-2">
        {fast.length ? (
          <section className="reveal min-w-0">
            <SectionHeader eyebrow="In a hurry" title="Fast pickup" subtitle="Ready in 8 minutes or less" href="/search?maxPrep=8&sort=prep" cta="More" />
            <Carousel itemClass="w-44">{fast.map((i) => <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} />)}</Carousel>
          </section>
        ) : null}
        {budget.length ? (
          <section className="reveal min-w-0">
            <SectionHeader eyebrow="Pocket friendly" title="Budget meals" subtitle={`Under ${inr(120)}`} href="/search?maxPrice=120" cta="More" />
            <Carousel itemClass="w-44">{budget.map((i) => <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} />)}</Carousel>
          </section>
        ) : null}
      </div>

      {combos.length ? (
        <section className="reveal">
          <SectionHeader eyebrow="Value" title="Campus combos" subtitle="More food, less money" />
          <Carousel>{combos.map((i) => <ItemTile key={i.id} item={i} qty={qty[i.id] ?? 0} />)}</Carousel>
        </section>
      ) : null}

      {swiggy.enabled ? (
        <Link href="/swiggy" className="reveal group flex items-center gap-4 rounded-[28px] border border-sand-dark/60 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift sm:gap-5 sm:p-6">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-ink-900 text-white">
            <Store className="size-6" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Beyond campus</span>
            <span className="block font-display text-lg font-semibold leading-snug text-ink-900">Craving something the campus outlets don&apos;t make?</span>
            <span className="block text-sm text-ink-500">
              {swiggy.connected ? `See Swiggy restaurants delivering to ${campus.short_name} and track your Swiggy orders.` : `Connect your Swiggy account to see restaurants delivering to ${campus.short_name}. Optional and read-only.`}
            </span>
            <PoweredBySwiggy className="mt-2" />
          </span>
          <ArrowRight className="size-5 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-700" aria-hidden />
        </Link>
      ) : null}

      <footer className="border-t border-sand-dark/70 pt-6 text-center text-xs leading-relaxed text-ink-400">
        All campus outlets shown are fictional sample outlets created for this concept demo. They are not real DTU vendors or Swiggy partners.
      </footer>
    </div>
  );
}
