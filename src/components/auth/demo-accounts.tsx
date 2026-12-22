"use client";

import { useState, useTransition } from "react";
import { Bike, ChefHat, GraduationCap, ShieldCheck, ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { demoLoginAction } from "@/app/actions/auth";
import type { Role } from "@/lib/constants";
import { cn } from "@/lib/cn";

const ACCOUNTS: { role: Role; label: string; who: string; email: string; does: string; icon: typeof Bike; tint: string }[] = [
  { role: "student", label: "Student", who: "Aarav · DTU CSE", email: "student@grabbit.demo", does: "Browse, schedule a pickup slot, pay (simulated), track, show QR", icon: GraduationCap, tint: "bg-brand-50 text-brand-600" },
  { role: "merchant", label: "Merchant", who: "Harpreet · Spice Route & Brew and Bites", email: "merchant@grabbit.demo", does: "Order board, prep queue, Batch Kitchen, QR verify, menu", icon: ChefHat, tint: "bg-amber-50 text-amber-700" },
  { role: "admin", label: "Admin", who: "Kavya · Campus operations", email: "admin@grabbit.demo", does: "KPIs, approvals, dispatch, promotions, settings, audit", icon: ShieldCheck, tint: "bg-sky-50 text-sky-700" },
  { role: "delivery_partner", label: "Delivery Partner", who: "Rahul · bicycle", email: "delivery@grabbit.demo", does: "Go online, accept jobs, collect, deliver with OTP", icon: Bike, tint: "bg-leaf-50 text-leaf-700" },
];

export function DemoAccounts({ next }: { next: string | null }) {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<Role | null>(null);
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-ink-900">Try the demo — one click per role</h2>
        <span className="text-[11px] text-ink-400">Fictional accounts</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACCOUNTS.map((a) => (
          <button
            key={a.role}
            type="button"
            disabled={pending}
            onClick={() => {
              setWhich(a.role);
              start(async () => {
                const r = await demoLoginAction(a.role, next);
                if (r?.error) toast.error(r.error);
              });
            }}
            className="group flex items-start gap-3 rounded-2xl border border-sand-dark bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card disabled:opacity-60"
          >
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", a.tint)}>
              {pending && which === a.role ? <Loader2 className="size-5 animate-spin" /> : <a.icon className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between text-sm font-semibold text-ink-900">
                Continue as {a.label}
                <ArrowRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
              </span>
              <span className="block truncate text-xs text-ink-500">{a.who}</span>
              <span className="mt-1 block text-[11px] leading-snug text-ink-400">{a.does}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
