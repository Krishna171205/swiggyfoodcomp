"use client";

import { useState } from "react";
import { Lock, LockOpen, Minus, Plus } from "lucide-react";
import { slotOverrideAction } from "@/app/actions/merchant";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fmtTime } from "@/lib/time";
import { cn } from "@/lib/cn";

export function SlotRow({ outletId, slot }: { outletId: string; slot: { start: string; end: string; capacity: number; booked: number; status: string } }) {
  const [cap, setCap] = useState(slot.capacity);
  const act = useAction(slotOverrideAction);
  const blocked = slot.status === "blocked";
  const fill = slot.capacity ? Math.min(1, slot.booked / slot.capacity) : 1;
  const dirty = cap !== slot.capacity;
  return (
    <li className={cn("grid grid-cols-[72px_minmax(0,1fr)] items-center gap-3 px-4 py-3 sm:grid-cols-[88px_minmax(0,1fr)_auto]", blocked && "bg-hatch")}>
      <div>
        <p className="font-display text-base font-semibold tabular">{fmtTime(slot.start)}</p>
        <p className="text-[11px] text-ink-400">to {fmtTime(slot.end)}</p>
      </div>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink-800 tabular">{slot.booked} / {slot.capacity} booked</span>
          {blocked ? <Badge tone="dark">Paused</Badge> : slot.status === "full" ? <Badge tone="danger">Full</Badge> : slot.status === "filling" ? <Badge tone="warning">Filling</Badge> : <Badge tone="success">Open</Badge>}
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sand">
          <div className={cn("h-full rounded-full", blocked ? "bg-ink-300" : slot.status === "full" ? "bg-nonveg" : slot.status === "filling" ? "bg-amber-500" : "bg-leaf-500")} style={{ width: `${fill * 100}%` }} />
        </div>
      </div>
      <div className="col-span-2 flex flex-wrap items-center justify-end gap-2 sm:col-span-1">
        <div className="inline-flex items-center rounded-xl border border-sand-dark bg-white">
          <button type="button" aria-label="Lower capacity" className="grid size-8 place-items-center text-ink-600 disabled:opacity-30" disabled={cap <= slot.booked} onClick={() => setCap((c) => Math.max(slot.booked, c - 1))}><Minus className="size-3.5" /></button>
          <span className="w-8 text-center text-sm font-semibold tabular">{cap}</span>
          <button type="button" aria-label="Raise capacity" className="grid size-8 place-items-center text-ink-600 disabled:opacity-30" disabled={cap >= 200} onClick={() => setCap((c) => Math.min(200, c + 1))}><Plus className="size-3.5" /></button>
        </div>
        {dirty ? <Button size="xs" loading={act.pending} onClick={() => act.run(outletId, slot.start, { capacity: cap })}>Save</Button> : null}
        <Button
          size="xs"
          variant={blocked ? "success" : "outline"}
          icon={blocked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
          loading={act.pending}
          onClick={() => act.run(outletId, slot.start, { blocked: !blocked })}
        >
          {blocked ? "Reopen" : "Pause"}
        </Button>
      </div>
    </li>
  );
}
