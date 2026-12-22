import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getSettings } from "@/server/services/platform";
import { ROLE_HOME } from "@/lib/constants";
import { LoginForm } from "@/components/auth/login-form";
import { DemoAccounts } from "@/components/auth/demo-accounts";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; signedout?: string }> }) {
  const sp = await searchParams;
  const actor = await getActor();
  if (actor) redirect(ROLE_HOME[actor.role]);
  const settings = await getSettings(await getDb());
  const demo = settings.demo_mode && process.env.DEMO_LOGIN !== "off";
  return (
    <div className="animate-rise">
      <h1 className="font-display text-3xl font-semibold text-ink-900">Welcome back</h1>
      <p className="mt-1 text-sm text-ink-500">Sign in to order, manage your outlet, run deliveries or oversee the campus.</p>
      {sp.signedout ? <p className="mt-4 rounded-xl bg-leaf-50 px-3 py-2 text-sm text-leaf-700">You&apos;ve been signed out.</p> : null}

      {demo ? (
        <section className="mt-6">
          <DemoAccounts next={sp.next ?? null} />
          <div className="my-6 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-ink-400">
            <span className="h-px flex-1 bg-sand-dark" /> or sign in with email <span className="h-px flex-1 bg-sand-dark" />
          </div>
        </section>
      ) : null}

      <LoginForm next={sp.next ?? ""} />
      <p className="mt-6 text-center text-sm text-ink-500">
        New here?{" "}
        <Link href="/register" className="font-semibold text-brand-600 hover:underline">
          Create a student account
        </Link>{" "}
        or{" "}
        <Link href="/register?type=merchant" className="font-semibold text-brand-600 hover:underline">
          apply as an outlet
        </Link>
      </p>
    </div>
  );
}
