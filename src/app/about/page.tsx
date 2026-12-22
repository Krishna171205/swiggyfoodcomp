import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, FlaskConical, PlugZap, Database, KeyRound } from "lucide-react";
import { getActor } from "@/server/auth/session";
import { authMode } from "@/server/auth/config";
import { swiggyIntegrationStatus } from "@/server/integrations/swiggy";
import { Logo } from "@/components/shared/logo";
import { ROLE_HOME } from "@/lib/constants";

export const metadata: Metadata = { title: "About this prototype" };

const REAL = [
  "Accounts and role-based access for students, merchants, admins and delivery partners",
  "Menus, carts, checkout pricing, promo validation and coins, all re-checked on the server",
  "Smart Slots: per-outlet capacity, atomic booking and alternatives when a slot fills",
  "Order lifecycle with validated transitions, single-use QR pickup codes and delivery OTPs",
  "Merchant order board, menu management, slot controls and analytics from real order data",
  "Admin approvals, dispatch, refunds, promotions, settings and an audit log",
  "Live updates between dashboards (server events, or Supabase Realtime when configured)",
];
const SIMULATED = [
  "Payments: UPI, card and Meal Pass charges are recorded as simulated. No gateway is connected and no money moves.",
  "Refunds are simulated state changes.",
  "Delivery route progress follows the partner's status taps on a schematic map. There is no live GPS.",
  "Outlets, menus, people and historical orders are fictional demo data, not real DTU businesses.",
  "Notifications are in-app only. Email, SMS and push are not connected.",
];

export default async function AboutPage() {
  const actor = await getActor();
  const swiggy = await swiggyIntegrationStatus();
  const mode = authMode();
  const back = actor ? ROLE_HOME[actor.role] : "/";
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <ArrowLeft className="size-4" /> Back to the app
      </Link>
      <div className="mt-6"><Logo /></div>
      <h1 className="mt-6 font-display text-3xl font-semibold sm:text-4xl">An independent concept prototype</h1>
      <p className="mt-3 text-lg text-ink-600">
        Grabbit Campus is a concept built for the Swiggy Innovation Challenge. It explores how campus food ordering could work with scheduled pickup slots, campus delivery and tools for
        the outlets that cook. It is <b>not an official Swiggy product or service</b>, and it is not affiliated with or endorsed by Swiggy or Delhi Technological University.
      </p>
      <p className="mt-2 font-display text-lg text-brand-600">Your campus food. Your time. Zero unnecessary waiting.</p>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-4 text-leaf-600" /> Works for real in this prototype</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            {REAL.map((r) => <li key={r}>• {r}</li>)}
          </ul>
        </div>
        <div className="rounded-[var(--radius-card)] border border-amber-200 bg-amber-50/60 p-5">
          <h2 className="flex items-center gap-2 font-semibold"><FlaskConical className="size-4 text-amber-600" /> Simulated or fictional</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            {SIMULATED.map((r) => <li key={r}>• {r}</li>)}
          </ul>
        </div>
      </section>

      <section className="mt-6 space-y-3 rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 text-sm shadow-card">
        <p className="flex items-start gap-2"><PlugZap className="mt-0.5 size-4 shrink-0 text-ink-400" /><span><b>{swiggy.name}:</b> {swiggy.detail}</span></p>
        <p className="flex items-start gap-2"><Database className="mt-0.5 size-4 shrink-0 text-ink-400" /><span><b>Data:</b> {mode === "supabase" ? "Supabase (Postgres with row-level security)." : "Local demo database (embedded Postgres with the same schema and row-level security). Configure Supabase to use a hosted database."}</span></p>
        <p className="flex items-start gap-2"><KeyRound className="mt-0.5 size-4 shrink-0 text-ink-400" /><span><b>Sign-in:</b> {mode === "supabase" ? "Supabase Auth." : "Local accounts with hashed passwords and signed session cookies."} Demo accounts are listed on the sign-in page while demo mode is on.</span></p>
      </section>
    </main>
  );
}
