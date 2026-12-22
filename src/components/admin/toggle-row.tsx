"use client";

import { Switch } from "@/components/ui/switch";

/** Label + help + switch, used across admin forms. */
export function ToggleRow({ label, help, checked, onChange, disabled }: { label: string; help?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink-800">{label}</p>
        {help ? <p className="text-xs text-ink-500">{help}</p> : null}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </div>
  );
}
