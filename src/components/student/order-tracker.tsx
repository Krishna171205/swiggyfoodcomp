"use client";

import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import type { Fulfilment, OrderStatus } from "@/lib/constants";
import { statusLabel, trackerSteps } from "@/lib/order-state";
import { fmtTime } from "@/lib/time";
import { cn } from "@/lib/cn";

export function OrderTracker({ status, fulfilment, times, cancelled }: { status: OrderStatus; fulfilment: Fulfilment; times: Partial<Record<OrderStatus, Date | string | null>>; cancelled?: { at: Date | string | null; reason: string | null } }) {
  const steps = trackerSteps(fulfilment);
  // For a cancelled order, show how far it got before it stopped.
  const reached = status === "cancelled" ? steps.filter((s) => times[s]).length - 1 : steps.indexOf(status);
  return (
    <ol className="relative">
      {steps.map((s, i) => {
        const done = i < reached || (i === reached && (status === "completed" || status === "cancelled"));
        const current = i === reached && status !== "completed" && status !== "cancelled";
        const t = times[s];
        return (
          <li key={s} className="relative flex gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 ? (
              <span className="absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5 overflow-hidden rounded bg-sand-dark/70" aria-hidden>
                <motion.span
                  className="block w-full bg-leaf-500"
                  initial={{ height: 0 }}
                  animate={{ height: i < reached ? "100%" : "0%" }}
                  transition={{ duration: 0.6, delay: i * 0.12, ease: "easeOut" }}
                />
              </span>
            ) : null}
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.08, type: "spring", stiffness: 300, damping: 20 }}
              className={cn(
                "relative z-10 grid size-7 shrink-0 place-items-center rounded-full border-2",
                done && "border-leaf-500 bg-leaf-500 text-white",
                current && "border-brand-500 bg-white text-brand-600",
                !done && !current && "border-sand-dark bg-white text-ink-300",
              )}
            >
              {done ? <Check className="size-4" strokeWidth={3} /> : current ? <span className="size-2.5 animate-pulse-soft rounded-full bg-brand-500" /> : <span className="size-1.5 rounded-full bg-current" />}
              {current ? <span className="absolute inset-0 animate-ping rounded-full border-2 border-brand-400 opacity-40" /> : null}
            </motion.span>
            <div className="min-w-0 pt-0.5">
              <p className={cn("text-sm font-semibold", done || current ? "text-ink-900" : "text-ink-400")}>{statusLabel(s, fulfilment)}</p>
              {t ? <p className="text-xs text-ink-500 tabular">{fmtTime(t)}</p> : current ? <p className="text-xs font-semibold text-brand-600">In progress</p> : null}
            </div>
          </li>
        );
      })}
      {status === "cancelled" ? (
        <li className="relative flex gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-nonveg text-white">
            <X className="size-4" strokeWidth={3} />
          </span>
          <div className="pt-0.5">
            <p className="text-sm font-semibold text-nonveg">Cancelled{cancelled?.at ? ` · ${fmtTime(cancelled.at)}` : ""}</p>
            {cancelled?.reason ? <p className="text-xs text-ink-500">{cancelled.reason}</p> : null}
          </div>
        </li>
      ) : null}
    </ol>
  );
}
