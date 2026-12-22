"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/components/ui/use-action";
import { resetDemoAction, saveSettingsAction } from "@/app/actions/admin";
import { SETTING_META, type SettingKey, type Settings } from "@/lib/settings";

const GROUPS = ["Money", "Kitchen & slots", "Orders", "Delivery", "Rewards", "Demo"] as const;

export function PlatformSettingsForm({ initial }: { initial: Settings }) {
  const [values, setValues] = useState<Record<string, number | boolean | string>>({ ...initial });
  const act = useAction(saveSettingsAction, { success: (n) => (n ? `Saved ${n} change${n === 1 ? "" : "s"}` : "Nothing changed") });
  const keys = Object.keys(SETTING_META) as SettingKey[];

  const { changes, errors } = useMemo(() => {
    const changes: Record<string, number | boolean> = {};
    const errors: Record<string, string> = {};
    for (const k of keys) {
      const meta = SETTING_META[k];
      const v = values[k];
      if (typeof initial[k] === "boolean") {
        if (v !== initial[k]) changes[k] = v as boolean;
        continue;
      }
      const n = Number(v);
      if (v === "" || !Number.isFinite(n)) { errors[k] = "Enter a number."; continue; }
      if ((meta.min !== undefined && n < meta.min) || (meta.max !== undefined && n > meta.max)) { errors[k] = `Must be ${meta.min}–${meta.max}.`; continue; }
      if (k === "pickup_slot_interval_min" && ![5, 10, 15, 20, 30].includes(n)) { errors[k] = "Use 5, 10, 15, 20 or 30."; continue; }
      if (n !== initial[k]) changes[k] = n;
    }
    return { changes, errors };
  }, [values, initial, keys]);
  const dirty = Object.keys(changes).length;
  const invalid = Object.keys(errors).length;

  return (
    <div className="space-y-6">
      {GROUPS.map((g) => (
        <section key={g} className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">{g}</h2>
          <div className="mt-3 grid gap-x-6 gap-y-4 md:grid-cols-2">
            {keys.filter((k) => SETTING_META[k].group === g).map((k) => {
              const meta = SETTING_META[k];
              if (typeof initial[k] === "boolean") {
                return (
                  <div key={k} className="flex items-start justify-between gap-4 rounded-xl bg-sand/40 p-3">
                    <div><p className="text-sm font-semibold">{meta.label}</p><p className="text-xs text-ink-500">{meta.help}</p></div>
                    <Switch checked={Boolean(values[k])} label={meta.label} onChange={(v) => setValues((x) => ({ ...x, [k]: v }))} />
                  </div>
                );
              }
              return (
                <Field key={k} label={`${meta.label}${meta.unit ? ` (${meta.unit})` : ""}`} htmlFor={`s-${k}`} hint={meta.help} error={errors[k]}>
                  <Input id={`s-${k}`} type="number" inputMode="decimal" min={meta.min} max={meta.max} value={String(values[k])} onChange={(e) => setValues((x) => ({ ...x, [k]: e.target.value }))} />
                </Field>
              );
            })}
          </div>
        </section>
      ))}
      <div className={`${dirty || invalid ? "sticky bottom-4 z-10 shadow-lift" : ""} flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-sand-dark/60 bg-white/95 p-3 backdrop-blur`}>
        <p className="mr-auto text-sm text-ink-600">{invalid ? `${invalid} field${invalid === 1 ? "" : "s"} need fixing` : dirty ? `${dirty} unsaved change${dirty === 1 ? "" : "s"}` : "All settings saved"}</p>
        <Button variant="ghost" disabled={!dirty} onClick={() => setValues({ ...initial })}>Discard</Button>
        <Button icon={<Save />} loading={act.pending} disabled={!dirty || invalid > 0} onClick={() => act.run(changes)}>Save settings</Button>
      </div>
    </div>
  );
}

export function DemoResetButton({ available, reason }: { available: boolean; reason: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const act = useAction(resetDemoAction, { onSuccess: () => { setOpen(false); setText(""); router.push("/admin"); } });
  return (
    <>
      <Button variant="danger" icon={<RotateCcw />} disabled={!available} onClick={() => setOpen(true)}>Reset demo data</Button>
      {!available && reason ? <p className="mt-2 text-xs text-ink-500">{reason}</p> : null}
      <Modal open={open} onOpenChange={(o) => !act.pending && setOpen(o)} title="Reset all demo data?" size="sm"
        description="Every order, outlet, menu, user profile and setting is replaced with fresh demo data anchored to now. Demo accounts keep working with the documented password. This can't be undone."
        footer={<><Button variant="ghost" disabled={act.pending} onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" loading={act.pending} disabled={text !== "RESET"} onClick={() => act.run(text)}>Reset everything</Button></>}>
        <Field label='Type "RESET" to confirm' htmlFor="reset-confirm">
          <Input id="reset-confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        </Field>
      </Modal>
    </>
  );
}
