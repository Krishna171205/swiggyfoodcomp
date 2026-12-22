"use client";

import { useState } from "react";
import type { OutletSettingsInput } from "@/server/services/merchant";
import { saveOutletSettingsAction } from "@/app/actions/merchant";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";

const DAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BANNERS = ["spice-route", "grill", "food-court", "wok", "dining", "cafe", "night-canteen", "green-bowl", "brunch"];

type Draft = Omit<OutletSettingsInput, "cuisines"> & { cuisines: string };

export function OutletSettingsForm({ outletId, initial }: { outletId: string; initial: OutletSettingsInput }) {
  const [d, setD] = useState<Draft>({ ...initial, cuisines: initial.cuisines.join(", ") });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((s) => ({ ...s, [k]: v }));
  const save = useAction(saveOutletSettingsAction);
  const n = (v: string) => (v === "" ? NaN : Number(v));
  const bannerChoices = BANNERS.map((b) => `/images/banners/${b}.jpg`);

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.run(outletId, { ...d, cuisines: d.cuisines.split(",").map((c) => c.trim()).filter(Boolean) });
      }}
    >
      <Card title="Outlet profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><Input value={d.name} onChange={(e) => set("name", e.target.value)} required maxLength={60} /></Field>
          <Field label="Tagline"><Input value={d.tagline ?? ""} onChange={(e) => set("tagline", e.target.value)} maxLength={80} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={d.description ?? ""} onChange={(e) => set("description", e.target.value)} rows={2} maxLength={300} /></Field>
          <Field label="Cuisines" hint="Comma separated, up to 6."><Input value={d.cuisines} onChange={(e) => set("cuisines", e.target.value)} /></Field>
          <Field label="Banner photo">
            <Select value={d.bannerUrl ?? ""} onChange={(e) => set("bannerUrl", e.target.value || null)}>
              <option value="">None</option>
              {d.bannerUrl && !bannerChoices.includes(d.bannerUrl) ? <option value={d.bannerUrl}>Current photo</option> : null}
              {bannerChoices.map((b) => (
                <option key={b} value={b}>{b.split("/").pop()!.replace(".jpg", "").replace(/-/g, " ")}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <Card title="Ordering">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Minimum order (₹)"><Input type="number" min={0} max={2000} value={d.minOrderValue} onChange={(e) => set("minOrderValue", n(e.target.value))} /></Field>
          <Field label="Packaging fee (₹)"><Input type="number" min={0} max={100} value={d.packagingFee} onChange={(e) => set("packagingFee", n(e.target.value))} /></Field>
          <Field label="Typical prep (min)"><Input type="number" min={1} max={180} value={d.avgPrepMinutes} onChange={(e) => set("avgPrepMinutes", n(e.target.value))} /></Field>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Toggle label="Smart Slot pickup" checked={d.supportsPickup} onChange={(v) => set("supportsPickup", v)} />
          <Toggle label="Campus delivery" checked={d.supportsDelivery} onChange={(v) => set("supportsDelivery", v)} />
          <Toggle label="Pay at counter (cash)" checked={d.acceptsCash} onChange={(v) => set("acceptsCash", v)} />
        </div>
      </Card>

      <Card title="Smart Slots & kitchen capacity" subtitle="These limits protect your counter from rush-hour pile-ups.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Slot length" hint="Changing this only affects new bookings.">
            <Select value={d.slotIntervalMinutes} onChange={(e) => set("slotIntervalMinutes", Number(e.target.value))}>
              {[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </Select>
          </Field>
          <Field label="Orders per slot" hint="Future slots at the old default follow this."><Input type="number" min={1} max={200} value={d.maxOrdersPerSlot} onChange={(e) => set("maxOrdersPerSlot", n(e.target.value))} /></Field>
          <Field label="Max cooking at once" hint="“Start preparing” is blocked past this."><Input type="number" min={1} max={100} value={d.maxConcurrentPreparing} onChange={(e) => set("maxConcurrentPreparing", n(e.target.value))} /></Field>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Toggle label="Batch Kitchen suggestions" checked={d.batchKitchenEnabled} onChange={(v) => set("batchKitchenEnabled", v)} />
          <Field label="Batch window (min)" hint="Orders with slots this close are grouped."><Input type="number" min={5} max={60} value={d.batchWindowMinutes} onChange={(e) => set("batchWindowMinutes", n(e.target.value))} disabled={!d.batchKitchenEnabled} /></Field>
        </div>
      </Card>

      <Card title="Opening hours" subtitle="Campus time (IST). Closing after midnight is supported.">
        <div className="space-y-2">
          {d.hours.map((h, i) => (
            <div key={h.day} className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 text-sm">
              <span className="font-semibold">{DAYS[h.day]}</span>
              <Input type="time" value={h.opens} disabled={h.isClosed} aria-label={`${DAYS[h.day]} opens`} onChange={(e) => set("hours", d.hours.map((x, j) => (j === i ? { ...x, opens: e.target.value } : x)))} />
              <Input type="time" value={h.closes} disabled={h.isClosed} aria-label={`${DAYS[h.day]} closes`} onChange={(e) => set("hours", d.hours.map((x, j) => (j === i ? { ...x, closes: e.target.value } : x)))} />
              <label className="flex items-center gap-1.5 text-xs text-ink-600">
                <input type="checkbox" checked={h.isClosed} onChange={(e) => set("hours", d.hours.map((x, j) => (j === i ? { ...x, isClosed: e.target.checked } : x)))} className="accent-brand-500" /> Closed
              </label>
            </div>
          ))}
        </div>
      </Card>

      <div className="sticky bottom-4 z-10 flex justify-end">
        <Button type="submit" size="lg" loading={save.pending} className="shadow-lift">Save settings</Button>
      </div>
    </form>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {subtitle ? <p className="text-xs text-ink-500">{subtitle}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border border-sand-dark/60 px-3 py-2.5 text-sm font-medium">
      {label}
      <Switch checked={checked} onChange={onChange} label={label} />
    </label>
  );
}
