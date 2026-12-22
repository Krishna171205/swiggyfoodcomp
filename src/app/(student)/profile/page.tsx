import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, Coins, Crown, Heart, LifeBuoy, Link2, PiggyBank, ReceiptText, Timer } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { deliveryPoints, favouritesDetail, listAddresses, mealPassStatus, mySupportTickets, studentProfile } from "@/server/services/student";
import { swiggyStatus } from "@/server/integrations/swiggy";
import { SwiggyConnectPanel, SwiggyNotice } from "@/components/swiggy/swiggy-ui";
import { Addresses, ProfileForm } from "@/components/student/profile-forms";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { FoodImage } from "@/components/shared/food-image";
import { Badge } from "@/components/ui/badge";
import { inr } from "@/lib/money";
import { fmtDate } from "@/lib/time";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ swiggy?: string; reason?: string }> }) {
  const sp = await searchParams;
  const ctx = await studentContext();
  if (!ctx.student) redirect("/login?next=/profile");
  const id = ctx.student.id;
  const [p, addresses, points, favs, tickets, pass, swiggy] = await Promise.all([
    studentProfile(ctx.db, id),
    listAddresses(ctx.db, id),
    ctx.campus ? deliveryPoints(ctx.db, ctx.campus.id) : Promise.resolve([]),
    favouritesDetail(ctx.db, id),
    mySupportTickets(ctx.db, id),
    mealPassStatus(ctx.db, id),
    swiggyStatus(id),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <SwiggyNotice state={sp.swiggy} reason={sp.reason} />
      <header className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] bg-ink-900 p-5 text-white shadow-lift sm:p-6">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-500 font-display text-2xl font-semibold">{p.full_name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-semibold">{p.full_name}</h1>
          <p className="truncate text-sm text-white/70">{p.email}{p.campus ? ` · ${p.campus}` : ""} · member since {fmtDate(p.created_at)}</p>
        </div>
        {pass.active ? (
          <Link href="/rewards" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold"><Crown className="size-4 text-amber-300" /> Meal Pass member</Link>
        ) : null}
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={<ReceiptText />} label="Orders completed" value={String(p.stats.orders)} />
        <Stat icon={<PiggyBank />} label="Saved on offers" value={inr(p.stats.saved)} />
        <Stat icon={<Coins />} label="Grabbit coins" value={String(p.coins)} href="/rewards" />
        <Stat icon={<Timer />} label="Queue time skipped" value={`~${p.stats.minutes_saved} min`} hint="Estimate: 8 min per scheduled pickup" />
      </section>

      <nav aria-label="Profile shortcuts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <QuickLink href="/rewards" icon={<Crown />} label={pass.active ? "Your Meal Pass" : "Meal Pass & coins"} sub={pass.active ? "Active · see savings" : `${p.coins} coins to spend`} />
        <QuickLink href="/notifications" icon={<Bell />} label="Notifications" sub={ctx.unread ? `${ctx.unread} unread` : "All caught up"} />
        <QuickLink href="#favourites" icon={<Heart />} label="Favourites" sub={`${favs.outlets.length + favs.items.length} saved`} />
        <QuickLink href="#support" icon={<LifeBuoy />} label="Help & support" sub={tickets.length ? `${tickets.filter((t) => t.status !== "resolved").length} open` : "No open requests"} />
      </nav>

      <Card id="favourites" title="Favourites" icon={<Heart className="size-4 text-brand-600" />}>
        {favs.outlets.length || favs.items.length ? (
          <div className="space-y-4">
            {favs.outlets.length ? (
              <div className="flex gap-3 overflow-x-auto scrollbar-none">
                {favs.outlets.map((o, n) => (
                  <Link key={o.id} href={`/outlets/${o.slug}`} className="w-40 shrink-0">
                    <FoodImage src={o.banner_url} alt={o.name} className="aspect-[4/3]" sizes="160px" priority={n < 2} />
                    <p className="mt-1.5 truncate text-sm font-semibold">{o.name}</p>
                    <p className="truncate text-xs text-ink-500">{o.cuisines.join(" · ")}</p>
                  </Link>
                ))}
              </div>
            ) : null}
            {favs.items.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {favs.items.map((i) => (
                  <li key={i.id}>
                    <Link href={`/outlets/${i.slug}?item=${i.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-cream">
                      <FoodImage src={i.image_url} alt={i.name} className="size-12 shrink-0 rounded-xl" sizes="48px" />
                      <span className="min-w-0 text-sm">
                        <span className="block truncate font-semibold">{i.name}</span>
                        <span className="block truncate text-xs text-ink-500">{i.outlet} · {inr(i.price)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-ink-500">Tap the heart on an outlet or dish to keep it here.</p>
        )}
      </Card>

      <Card id="spots" title="Saved delivery spots">
        <Addresses addresses={addresses} points={points} />
      </Card>

      <Card id="details" title="Your details">
        <ProfileForm
          profile={{ full_name: p.full_name, phone: p.phone, student_id: p.student_id, campus_id: p.campus_id, notification_prefs: p.notification_prefs, email: p.email }}
          campuses={ctx.campuses.map((c) => ({ id: c.id, name: c.name }))} />
      </Card>

      {swiggy.enabled ? (
        <Card id="swiggy" title="Connected accounts" icon={<Link2 className="size-4 text-brand-600" />}>
          <SwiggyConnectPanel status={swiggy} back="/profile" />
          {swiggy.connected ? (
            <Link href="/swiggy" className="mt-3 inline-flex text-sm font-semibold text-brand-600 hover:text-brand-700">Open Beyond campus →</Link>
          ) : null}
        </Card>
      ) : null}

      <Card id="support" title="Support requests" icon={<LifeBuoy className="size-4 text-brand-600" />}>
        {tickets.length ? (
          <ul className="divide-y divide-sand text-sm">
            {tickets.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.subject}</span>
                  <span className="text-xs text-ink-500">{fmtDate(t.created_at)}{t.order_number ? ` · ${t.order_number}` : ""}</span>
                </span>
                <Badge tone={t.status === "resolved" ? "success" : "warning"}>{t.status}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-500">No support requests. Use “Get help” on any order if something goes wrong.</p>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sand-dark/60 pt-6">
        <Link href="/about" className="text-sm font-semibold text-ink-600 hover:text-ink-900">About this prototype</Link>
        <SignOutButton />
      </div>
    </div>
  );
}

function Card({ id, title, icon, children }: { id?: string; title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card sm:p-6">
      <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-semibold">{icon}{title}</h2>
      {children}
    </section>
  );
}

function Stat({ icon, label, value, hint, href }: { icon: React.ReactNode; label: string; value: string; hint?: string; href?: string }) {
  const body = (
    <>
      <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600 [&_svg]:size-4.5">{icon}</span>
      <p className="mt-2 font-display text-xl font-semibold tabular">{value}</p>
      <p className="text-xs text-ink-500">{label}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-ink-400">{hint}</p> : null}
    </>
  );
  const cls = "block rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card";
  return href ? <Link href={href} className={`${cls} hover:shadow-lift`}>{body}</Link> : <div className={cls}>{body}</div>;
}

function QuickLink({ href, icon, label, sub }: { href: string; icon: React.ReactNode; label: string; sub: string }) {
  return (
    <Link href={href} className="group flex flex-col gap-2.5 rounded-2xl border border-sand-dark/60 bg-white p-3.5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.98] lg:flex-row lg:items-center lg:gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 [&_svg]:size-5">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink-900">{label}</span>
        <span className="block truncate text-xs text-ink-500">{sub}</span>
      </span>
    </Link>
  );
}
