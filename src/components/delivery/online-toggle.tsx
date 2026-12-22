"use client";

import { Power } from "lucide-react";
import { useAction } from "@/components/ui/use-action";
import { setOnlineAction } from "@/app/actions/delivery";
import { cn } from "@/lib/cn";

/** Go online / offline. Going offline is refused by the server while a delivery is in progress. */
export function OnlineToggle({ online, busy, compact }: { online: boolean; busy: boolean; compact?: boolean }) {
  const act = useAction(setOnlineAction);
  const blocked = online && busy;
  if (compact) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={online}
        disabled={act.pending || blocked}
        title={blocked ? "Finish your current delivery before going offline" : undefined}
        onClick={() => act.run(!online)}
        className={cn("inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs font-bold transition disabled:opacity-70", online ? "bg-leaf-600 text-white" : "bg-ink-200 text-ink-700")}
      >
        <span className={cn("size-2 rounded-full", online ? "animate-pulse-soft bg-white" : "bg-ink-500")} />
        {online ? "Online" : "Offline"}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={act.pending || blocked}
      onClick={() => act.run(!online)}
      className={cn(
        "flex w-full items-center gap-4 rounded-[var(--radius-card)] p-5 text-left shadow-card transition disabled:cursor-not-allowed",
        online ? "bg-leaf-600 text-white" : "bg-ink-900 text-white hover:bg-ink-800",
      )}
    >
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-full", online ? "bg-white/20" : "bg-brand-500")}>
        <Power className="size-7" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-xl font-semibold">{online ? "You're online" : "You're offline"}</span>
        <span className="block text-sm text-white/80">
          {blocked ? "Finish your current delivery before going offline." : online ? "Tap to go offline. Pending offers return to the pool." : "Tap to go online and start receiving delivery requests."}
        </span>
      </span>
      {act.pending ? <span className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : null}
    </button>
  );
}
