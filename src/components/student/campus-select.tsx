"use client";

import { MapPin, ChevronDown, Check } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { setCampusAction } from "@/app/actions/student";
import { cn } from "@/lib/cn";

export function CampusSelect({ campus, campuses }: { campus: { id: string; name: string } | null; campuses: { id: string; name: string; short: string }[] }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction(setCampusAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 shrink-0 items-center gap-1.5 rounded-xl px-2 py-1.5 text-left hover:bg-white">
        <MapPin className="size-4 shrink-0 text-brand-500" />
        <span className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase leading-3 tracking-wider text-ink-400">Campus</span>
          <span className="block truncate text-sm font-bold leading-5 text-ink-900">{campus?.name ?? "Choose campus"}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-ink-400" />
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Choose your campus" description="Outlets, pickup points and delivery zones depend on your campus." sheet size="sm">
        <ul className="space-y-2 pt-1">
          {campuses.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(c.id)}
                className={cn("flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition", c.id === campus?.id ? "border-brand-300 bg-brand-50" : "border-sand-dark bg-white hover:border-ink-300")}
              >
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{c.name}</span>
                  <span className="block text-xs text-ink-500">{c.short}</span>
                </span>
                {c.id === campus?.id ? <Check className="size-5 text-brand-600" /> : null}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-400">More campuses can be added by an admin under Admin → Campuses.</p>
      </Modal>
    </>
  );
}
