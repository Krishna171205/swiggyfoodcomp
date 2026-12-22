import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/session";
import { read } from "@/server/services/tx";
import { listCampuses } from "@/server/services/catalog";
import { ROLE_HOME } from "@/lib/constants";
import { RegisterForms } from "@/components/auth/register-forms";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const actor = await getActor();
  if (actor) redirect(ROLE_HOME[actor.role]);
  const campuses = await read((q) => listCampuses(q));
  return (
    <div className="animate-rise">
      <h1 className="font-display text-3xl font-semibold text-ink-900">{type === "merchant" ? "Sell on campus" : "Join Grabbit Campus"}</h1>
      <p className="mt-1 text-sm text-ink-500">
        {type === "merchant" ? "Apply to list your outlet. An admin reviews every application before students can see it." : "Order ahead from campus outlets and pick up without the queue."}
      </p>
      <RegisterForms type={type === "merchant" ? "merchant" : "student"} campuses={campuses.map((c) => ({ id: c.id, name: c.name }))} />
      <p className="mt-6 text-center text-sm text-ink-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand-600 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
