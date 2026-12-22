"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, PauseCircle, PlayCircle, Timer } from "lucide-react";
import { selectOutletAction, setAcceptingAction } from "@/app/actions/merchant";
import { Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export function OutletSwitcher({ outlets, current, tone = "dark" }: { outlets: { id: string; name: string; status: string }[]; current: string; tone?: "dark" | "light" }) {
  const [pending, start] = useTransition();
  if (outlets.length < 2) return null;
  return (
    <label className="relative block">
      <span className="sr-only">Switch outlet</span>
      <select
        value={current}
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          start(async () => {
            const r = await selectOutletAction(id);
            if (!r.ok) toast.error(r.error);
          });
        }}
        className={cn(
          "h-10 w-full appearance-none rounded-xl border pl-3 pr-8 text-sm font-semibold outline-none",
          tone === "dark" ? "border-white/15 bg-white/10 text-white [&>option]:text-ink-900" : "border-sand-dark bg-white text-ink-900",
        )}
      >
        {outlets.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}{o.status !== "active" ? ` (${o.status})` : ""}
          </option>
        ))}
      </select>
      <ChevronDown className={cn("pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2", tone === "dark" ? "text-white/60" : "text-ink-400")} />
    </label>
  );
}

/** Open / pause / temporarily close — the switch merchants reach for most. */
export function AcceptingControl({ outletId, accepting, closedUntil, live }: { outletId: string; accepting: boolean; closedUntil: string | null; live: boolean }) {
  const [open, setOpen] = useState(false);
  const [mins, setMins] = useState("30");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const paused = Boolean(closedUntil && new Date(closedUntil) > new Date());
  const isOpen = accepting && !paused;

  const send = (input: { accepting: boolean; closeForMinutes?: number | null; note?: string | null }, msg: string) =>
    start(async () => {
      const r = await setAcceptingAction(outletId, input);
      if (r.ok) {
        toast.success(msg);
        setOpen(false);
      } else toast.error(r.error);
    });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!live}
        title={live ? "Change ordering status" : "Your outlet isn't live yet"}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition disabled:opacity-50",
          isOpen ? "bg-leaf-50 text-leaf-700 ring-1 ring-leaf-100 hover:bg-leaf-100" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100",
        )}
      >
        <span className={cn("size-2 rounded-full", isOpen ? "animate-pulse-soft bg-leaf-500" : "bg-amber-500")} />
        {!live ? "Not live" : isOpen ? "Taking orders" : paused ? "Temporarily closed" : "Paused"}
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Ordering status" description="Students see this instantly. Orders already placed are not affected." size="sm">
        <div className="space-y-3">
          {isOpen ? (
            <Button variant="outline" className="w-full justify-start" icon={<PauseCircle className="size-4" />} loading={pending} onClick={() => send({ accepting: false, note: note || "Paused by the outlet" }, "Paused new orders")}>
              Pause new orders until I reopen
            </Button>
          ) : (
            <Button variant="success" className="w-full justify-start" icon={<PlayCircle className="size-4" />} loading={pending} onClick={() => send({ accepting: true }, "Taking orders again")}>
              Start taking orders
            </Button>
          )}
          <div className="rounded-2xl border border-sand-dark/60 p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Timer className="size-4 text-brand-600" /> Close for a while</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="For">
                <Select value={mins} onChange={(e) => setMins(e.target.value)}>
                  {[15, 30, 45, 60, 90, 120, 240].map((m) => (
                    <option key={m} value={m}>{m >= 60 ? `${m / 60} hour${m > 60 ? "s" : ""}` : `${m} min`}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Note for students">
                <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="e.g. Gas refill" />
              </Field>
            </div>
            <Button size="sm" variant="dark" className="mt-3" loading={pending} onClick={() => send({ accepting: true, closeForMinutes: Number(mins), note: note || null }, `Closed for ${mins} minutes`)}>
              Close temporarily
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
