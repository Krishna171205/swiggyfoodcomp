"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import type { CartLine } from "@/server/services/cart";
import { setLineQuantityAction } from "@/app/actions/student";
import { FoodImage } from "@/components/shared/food-image";
import { VegMark } from "@/components/shared/veg-mark";
import { inr } from "@/lib/money";
import { cn } from "@/lib/cn";
import { QtyStepper } from "./qty-stepper";

export function CartLines({ lines }: { lines: CartLine[] }) {
  return (
    <ul className="divide-y divide-sand">
      {lines.map((l) => (
        <Line key={l.id} line={l} />
      ))}
    </ul>
  );
}

function Line({ line }: { line: CartLine }) {
  const [pending, start] = useTransition();
  const set = (n: number) =>
    start(async () => {
      const r = await setLineQuantityAction(line.id, n);
      if (!r.ok) toast.error(r.error);
    });
  return (
    <li className={cn("flex gap-3 py-4", pending && "opacity-70")}>
      <FoodImage src={line.imageUrl} alt={line.name} className={cn("size-16 shrink-0", !line.available && "grayscale")} sizes="64px" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <VegMark veg={line.isVeg} className="mt-1" />
          <div className="min-w-0">
            <p className="font-semibold text-ink-900">{line.name}</p>
            {line.variant ? <p className="text-xs text-ink-500">{line.variant.name}</p> : null}
            {line.addons.length ? <p className="text-xs text-ink-500">+ {line.addons.map((a) => a.name).join(", ")}</p> : null}
            {line.instructions ? <p className="mt-0.5 text-xs italic text-ink-500">“{line.instructions}”</p> : null}
            {!line.available ? <p className="mt-1 text-xs font-semibold text-nonveg">Unavailable right now</p> : null}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <QtyStepper size="sm" value={line.quantity} pending={pending} onChange={set} />
            <button type="button" onClick={() => set(0)} disabled={pending} className="rounded-lg p-1.5 text-ink-400 hover:bg-sand hover:text-nonveg" aria-label={`Remove ${line.name}`}>
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="text-right">
            <p className="font-semibold tabular text-ink-900">{inr(line.lineTotal)}</p>
            <p className="text-[11px] text-ink-400 tabular">{inr(line.unitPrice)} each</p>
          </div>
        </div>
      </div>
    </li>
  );
}
