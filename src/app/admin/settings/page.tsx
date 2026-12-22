import type { Metadata } from "next";
import { Database, KeyRound, Radio, Plug } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { getSettings } from "@/server/services/platform";
import { isSupabaseDb } from "@/server/db";
import { authMode } from "@/server/auth/config";
import { swiggyIntegrationStatus } from "@/server/integrations/swiggy";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DemoResetButton, PlatformSettingsForm } from "@/components/admin/settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettings() {
  const { db } = await adminRequest();
  const settings = await getSettings(db);
  const supabase = isSupabaseDb();
  const resetAllowed = !supabase || process.env.ALLOW_DEMO_RESET === "true";
  const swiggy = await swiggyIntegrationStatus({ live: true, counts: true });

  return (
    <div className="space-y-8">
      <PageHeader title="Platform settings" subtitle="Defaults for fees, slots, delivery and rewards. Changes apply immediately, are audited, and every open dashboard refreshes." />
      <PlatformSettingsForm initial={settings} />

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">System</h2>
          <ul className="mt-3 space-y-3 text-sm">
            <li className="flex items-start gap-3"><Database className="mt-0.5 size-4 text-ink-400" /><div><p className="font-semibold">Database <Badge tone={supabase ? "success" : "info"}>{supabase ? "Supabase Postgres" : "Local PGlite (demo)"}</Badge></p><p className="text-xs text-ink-500">{supabase ? "DATABASE_URL is set; RLS policies are enforced by Postgres." : "Embedded Postgres with the same migrations and RLS policies. Data persists on this machine."}</p></div></li>
            <li className="flex items-start gap-3"><KeyRound className="mt-0.5 size-4 text-ink-400" /><div><p className="font-semibold">Authentication <Badge tone={authMode() === "supabase" ? "success" : "info"}>{authMode() === "supabase" ? "Supabase Auth" : "Local demo auth"}</Badge></p><p className="text-xs text-ink-500">Passwords are hashed and never visible to admins. Roles are read from profiles on every request.</p></div></li>
            <li className="flex items-start gap-3"><Radio className="mt-0.5 size-4 text-ink-400" /><div><p className="font-semibold">Live updates</p><p className="text-xs text-ink-500">Server-sent events from this server{process.env.NEXT_PUBLIC_SUPABASE_URL ? " plus Supabase Realtime" : ""}, with polling as a fallback.</p></div></li>
            <li className="flex items-start gap-3"><Plug className="mt-0.5 size-4 text-ink-400" /><div><p className="font-semibold">Swiggy MCP <Badge tone={swiggy.connected ? "success" : "neutral"}>{swiggy.connected ? "Connected" : "Not connected"}</Badge></p><p className="text-xs text-ink-500">{swiggy.detail}</p></div></li>
          </ul>
        </div>
        <div className="rounded-[var(--radius-card)] border border-red-200 bg-red-50/40 p-5">
          <h2 className="font-display text-lg font-semibold text-red-900">Demo data</h2>
          <p className="mt-1 text-sm text-ink-700">Restore the DTU demo: 6 outlets with full menus, seeded order history, live orders and the demo accounts. Use it before a presentation or after testing.</p>
          <div className="mt-4">
            <DemoResetButton available={resetAllowed} reason={resetAllowed ? null : "Disabled on this Supabase deployment. Set ALLOW_DEMO_RESET=true on the server to enable it."} />
          </div>
        </div>
      </section>
    </div>
  );
}
