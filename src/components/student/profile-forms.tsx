"use client";

import { useState } from "react";
import { MapPin, Star, Trash2 } from "lucide-react";
import { addAddressAction, removeAddressAction, setDefaultAddressAction, updateProfileAction } from "@/app/actions/student";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { ConfirmButton } from "@/components/ui/dialog";
import { toast } from "sonner";

type Profile = { full_name: string; phone: string | null; student_id: string | null; campus_id: string | null; notification_prefs: Record<string, boolean>; email: string };

const PREFS: { key: string; label: string; help: string }[] = [
  { key: "order_updates", label: "Order updates", help: "Accepted, ready, out for delivery" },
  { key: "offers", label: "Offers", help: "New campus promotions" },
  { key: "campus_polls", label: "Campus polls", help: "New Campus Cravings polls" },
];

export function ProfileForm({ profile, campuses }: { profile: Profile; campuses: { id: string; name: string }[] }) {
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [studentId, setStudentId] = useState(profile.student_id ?? "");
  const [campusId, setCampusId] = useState(profile.campus_id ?? campuses[0]?.id ?? "");
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => Object.fromEntries(PREFS.map((p) => [p.key, profile.notification_prefs?.[p.key] ?? true])));
  const { run, pending } = useAction(updateProfileAction, { success: "Profile saved" });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run({ fullName: name, phone: phone.trim() || null, studentId: studentId.trim() || null, campusId: campusId || null, notificationPrefs: prefs });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
        </Field>
        <Field label="Email" hint="Used to sign in. Can't be changed here.">
          <Input value={profile.email} disabled />
        </Field>
        <Field label="Phone" hint="Optional">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} />
        </Field>
        <Field label="College ID" hint="Optional">
          <Input value={studentId} onChange={(e) => setStudentId(e.target.value)} maxLength={30} />
        </Field>
        <Field label="Home campus" className="sm:col-span-2">
          <Select value={campusId} onChange={(e) => setCampusId(e.target.value)}>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
      </div>
      <fieldset className="rounded-2xl border border-sand-dark/60 p-4">
        <legend className="px-1 text-sm font-semibold text-ink-800">In-app notifications</legend>
        <div className="space-y-3">
          {PREFS.map((p) => (
            <div key={p.key} className="flex items-center justify-between gap-3">
              <span className="text-sm">
                <span className="font-medium text-ink-900">{p.label}</span>
                <span className="block text-xs text-ink-500">{p.help}</span>
              </span>
              <Switch checked={prefs[p.key]} onChange={(v) => setPrefs((s) => ({ ...s, [p.key]: v }))} label={p.label} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-ink-400">Notifications appear in the app (bell icon and live toasts). Email, SMS and push are not connected in this prototype.</p>
      </fieldset>
      <Button type="submit" loading={pending}>Save profile</Button>
    </form>
  );
}

export function Addresses({ addresses, points }: { addresses: { id: string; label: string; note: string | null; is_default: boolean; location: string }[]; points: { id: string; name: string }[] }) {
  const [locationId, setLocationId] = useState(points[0]?.id ?? "");
  const [label, setLabel] = useState("Hostel");
  const [note, setNote] = useState("");
  const [makeDefault, setMakeDefault] = useState(addresses.length === 0);
  const add = useAction(addAddressAction, { success: "Location saved", onSuccess: () => setNote("") });
  const setDefault = useAction(setDefaultAddressAction, { success: "Default updated" });
  return (
    <div className="space-y-4">
      {addresses.length ? (
        <ul className="divide-y divide-sand rounded-2xl border border-sand-dark/60">
          {addresses.map((a) => (
            <li key={a.id} className="flex items-center gap-3 p-3">
              <MapPin className="size-4 shrink-0 text-brand-600" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-ink-900">
                  {a.label} {a.is_default ? <span className="ml-1 rounded bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Default</span> : null}
                </p>
                <p className="truncate text-xs text-ink-500">{a.location}{a.note ? ` · ${a.note}` : ""}</p>
              </div>
              {!a.is_default ? (
                <Button size="xs" variant="ghost" icon={<Star className="size-3.5" />} loading={setDefault.pending} onClick={() => setDefault.run(a.id)}>
                  Default
                </Button>
              ) : null}
              <ConfirmButton
                size="xs"
                variant="ghost"
                icon={<Trash2 className="size-3.5" />}
                title={`Remove “${a.label}”?`}
                confirmLabel="Remove"
                confirmVariant="danger"
                onConfirm={async () => {
                  const r = await removeAddressAction(a.id);
                  if (!r.ok) {
                    toast.error(r.error);
                    return false;
                  }
                  toast.success("Location removed");
                }}
              >
                <span className="sr-only">Remove</span>
              </ConfirmButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-500">No saved delivery spots yet. Save your hostel or department to check out faster.</p>
      )}
      {points.length ? (
        <form
          className="grid gap-3 rounded-2xl bg-cream p-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            add.run({ locationId, label, note: note.trim() || null, makeDefault });
          }}
        >
          <Field label="Campus location">
            <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {points.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Label">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={30} required />
          </Field>
          <Field label="Room / landmark" className="sm:col-span-2">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. Room 214, 2nd floor" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="size-4 accent-brand-500" /> Make default
          </label>
          <div className="sm:text-right">
            <Button type="submit" size="sm" loading={add.pending}>Save location</Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
