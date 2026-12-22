"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerMerchantAction, registerStudentAction, type FormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";

function ErrorNote({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
      {error}
    </p>
  ) : null;
}

export function RegisterForms({ type, campuses }: { type: "student" | "merchant"; campuses: { id: string; name: string }[] }) {
  return (
    <div className="mt-6">
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-sand p-1 text-sm font-semibold">
        {(["student", "merchant"] as const).map((t) => (
          <Link key={t} href={t === "merchant" ? "/register?type=merchant" : "/register"} replace className={cn("rounded-xl py-2 text-center transition", t === type ? "bg-white text-ink-900 shadow-card" : "text-ink-500 hover:text-ink-800")}>
            {t === "student" ? "I'm a student" : "I run an outlet"}
          </Link>
        ))}
      </div>
      {type === "student" ? <StudentForm campuses={campuses} /> : <MerchantForm campuses={campuses} />}
    </div>
  );
}

function StudentForm({ campuses }: { campuses: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerStudentAction, {});
  const f = state.fields ?? {};
  return (
    <form action={action} className="space-y-4">
      <Field label="Full name" htmlFor="fullName">
        <Input id="fullName" name="fullName" autoComplete="name" required defaultValue={f.fullName} />
      </Field>
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={f.email} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Campus" htmlFor="campusId">
          <Select id="campusId" name="campusId" defaultValue={f.campusId || campuses[0]?.id} required>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Student ID (optional)" htmlFor="studentId">
          <Input id="studentId" name="studentId" placeholder="2K24/CO/001" defaultValue={f.studentId} />
        </Field>
      </div>
      <Field label="Password" htmlFor="password" hint="At least 8 characters.">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <ErrorNote error={state.error} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Create account
      </Button>
    </form>
  );
}

function MerchantForm({ campuses }: { campuses: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerMerchantAction, {});
  const f = state.fields ?? {};
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Outlet name" htmlFor="businessName">
          <Input id="businessName" name="businessName" required defaultValue={f.businessName} placeholder="e.g. Chai Point Corner" />
        </Field>
        <Field label="What do you sell?" htmlFor="businessCategory">
          <Input id="businessCategory" name="businessCategory" required defaultValue={f.businessCategory} placeholder="e.g. Tea & snacks" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="fullName">
          <Input id="fullName" name="fullName" autoComplete="name" required defaultValue={f.fullName} />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <Input id="phone" name="phone" type="tel" autoComplete="tel" required defaultValue={f.phone} placeholder="+91 98xxxxxxx" />
        </Field>
      </div>
      <Field label="Email" htmlFor="m-email">
        <Input id="m-email" name="email" type="email" autoComplete="email" required defaultValue={f.email} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Campus" htmlFor="m-campus">
          <Select id="m-campus" name="campusId" defaultValue={f.campusId || campuses[0]?.id}>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Proposed location" htmlFor="proposedLocation">
          <Input id="proposedLocation" name="proposedLocation" defaultValue={f.proposedLocation} placeholder="Food court counter 4" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Operating hours" htmlFor="operatingHours">
          <Input id="operatingHours" name="operatingHours" defaultValue={f.operatingHours} placeholder="Mon–Sat, 9:00–21:00" />
        </Field>
        <Field label="Cuisines" htmlFor="cuisines" hint="Comma separated">
          <Input id="cuisines" name="cuisines" defaultValue={f.cuisines} placeholder="Chaat, Snacks" />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-semibold text-ink-700">Fulfilment</legend>
        <div className="flex gap-3 text-sm">
          <label className="flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2">
            <input type="checkbox" name="fulfil_pickup" defaultChecked className="accent-brand-500" /> Scheduled pickup
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2">
            <input type="checkbox" name="fulfil_delivery" className="accent-brand-500" /> Campus delivery
          </label>
        </div>
      </fieldset>
      <Field label="Password" htmlFor="m-password" hint="At least 8 characters.">
        <Input id="m-password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <ErrorNote error={state.error} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Submit application
      </Button>
    </form>
  );
}
