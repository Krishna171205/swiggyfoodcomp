"use client";

import { useState } from "react";
import { Zap, Lock } from "lucide-react";
import type { SlotView } from "@/lib/slots";
import { fmtTime } from "@/lib/time";
import { cn } from "@/lib/cn";

export const slotKey = (s: SlotView) => new Date(s.start).toISOString();

/**
 * Smart Slots: every chip shows real remaining capacity for that window,
 * computed on the server from bookings. Full and paused windows can't be chosen.
 */
export function SlotPicker({ slots, value, onChange, verb }: { slots: SlotView[]; value: string; onChange: (v: string) => void; verb: "Pickup" | "Leaves kitchen" }) {
  const [showAll, setShowAll] = useState(false);
  const rec = slots.find((s) => s.recommended);
  const visible = showAll ? slots : slots.slice(0, 12);

  if (!slots.length) {
    return <p className="rounded-xl bg-sand/60 p-4 text-sm text-ink-600">No slots are left today. The outlet may be closing soon or fully booked.</p>;
  }

  return (
    <div>
      {rec ? (
        <button
          type="button"
          onClick={() => onChange("asap")}
          aria-pressed={value === "asap"}
          className={cn(
            "mb-3 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition",
            value === "asap" ? "border-brand-500 bg-brand-50" : "border-sand-dark bg-white hover:border-brand-200",
          )}
        >
          <span className="grid size-10 place-items-center rounded-xl bg-brand-500 text-white">
            <Zap className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">Earliest available · {fmtTime(rec.start)}</span>
            <span className="block text-xs text-ink-500">{verb} window {fmtTime(rec.start)}–{fmtTime(rec.end)} · {rec.available} of {rec.capacity} places left</span>
          </span>
        </button>
      ) : null}
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">Or pick a time</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6" role="radiogroup" aria-label={`${verb} slot`}>
        {visible.map((s) => {
          const key = slotKey(s);
          const bookable = s.status === "available" || s.status === "filling";
          const selected = value === key;
          const fill = s.capacity ? Math.min(1, s.booked / s.capacity) : 1;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!bookable}
              onClick={() => onChange(key)}
              title={s.status === "blocked" ? "Paused by the outlet" : s.status === "full" ? "Fully booked" : `${s.available} of ${s.capacity} places left`}
              className={cn(
                "relative overflow-hidden rounded-xl border px-2 pb-2.5 pt-2 text-left transition",
                selected ? "border-brand-500 bg-brand-50 ring-2 ring-brand-200" : bookable ? "border-sand-dark bg-white hover:border-brand-300" : "cursor-not-allowed border-sand bg-sand/50 opacity-70",
              )}
            >
              <span className={cn("block text-sm font-bold tabular", bookable ? "text-ink-900" : "text-ink-400 line-through")}>{fmtTime(s.start)}</span>
              <span
                className={cn(
                  "mt-0.5 flex items-center gap-1 text-[11px] font-semibold",
                  s.status === "available" && "text-leaf-700",
                  s.status === "filling" && "text-amber-700",
                  (s.status === "full" || s.status === "blocked") && "text-ink-400",
                )}
              >
                {s.status === "blocked" ? <><Lock className="size-3" /> Paused</> : s.status === "full" ? "Full" : s.status === "filling" ? `${s.available} left` : `${s.available} open`}
              </span>
              <span className="absolute inset-x-0 bottom-0 h-1 bg-sand">
                <span className={cn("block h-full", s.status === "filling" ? "bg-amber-500" : s.status === "available" ? "bg-leaf-500" : "bg-ink-300")} style={{ width: `${Math.round(fill * 100)}%` }} />
              </span>
            </button>
          );
        })}
      </div>
      {slots.length > 12 ? (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-3 text-sm font-semibold text-brand-600 hover:text-brand-700">
          {showAll ? "Show fewer times" : `Show ${slots.length - 12} later slots`}
        </button>
      ) : null}
    </div>
  );
}
