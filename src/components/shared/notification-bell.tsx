"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/dialog";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { listNotificationsAction, markNotificationsReadAction } from "@/app/actions/student";
import { relativeMinutes } from "@/lib/time";
import { cn } from "@/lib/cn";

export type NotificationItem = { id: string; title: string; body: string | null; link: string | null; read_at: Date | null; created_at: Date };

/** Bell + notification sheet for staff dashboards. Loads on open so it always shows the latest. */
export function NotificationBell({ unread, tone = "light" }: { unread: number; tone?: "light" | "dark" }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const shown = count ?? unread;

  const load = () =>
    start(async () => {
      const r = await listNotificationsAction();
      if (r.ok) {
        setItems(r.data.items);
        setCount(r.data.unread);
      }
    });

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          load();
        }}
        className={cn("relative grid size-10 place-items-center rounded-xl transition", tone === "dark" ? "text-white/80 hover:bg-white/10" : "text-ink-700 hover:bg-sand")}
        aria-label={`Notifications${shown ? `, ${shown} unread` : ""}`}
      >
        <Bell className="size-5" />
        {shown ? <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">{shown > 9 ? "9+" : shown}</span> : null}
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Notifications"
        size="md"
        footer={
          <button
            type="button"
            disabled={!shown || pending}
            onClick={() =>
              start(async () => {
                await markNotificationsReadAction(null);
                setCount(0);
                setItems((xs) => xs?.map((x) => ({ ...x, read_at: x.read_at ?? new Date() })) ?? null);
              })
            }
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 disabled:text-ink-300"
          >
            <CheckCheck className="size-4" /> Mark all read
          </button>
        }
      >
        {items === null ? (
          <p className="flex items-center justify-center gap-2 p-6 text-sm text-ink-400"><Loader2 className="size-4 animate-spin" /> Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-sm text-ink-500">You&apos;re all caught up.</p>
        ) : (
          <NotificationList items={items} onPick={(n) => { setOpen(false); if (!n.read_at) void markNotificationsReadAction(n.id); }} />
        )}
      </Modal>
    </>
  );
}

export function NotificationList({ items, onPick }: { items: NotificationItem[]; onPick?: (n: NotificationItem) => void }) {
  return (
    <ul className="-mx-2 divide-y divide-sand">
      {items.map((n) => {
        const body = (
          <>
            <span className="flex items-start justify-between gap-2">
              <span className={cn("text-sm", n.read_at ? "text-ink-700" : "font-semibold text-ink-900")}>{n.title}</span>
              {!n.read_at ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500" /> : null}
            </span>
            {n.body ? <span className="block text-xs text-ink-500">{n.body}</span> : null}
            <span className="block text-[11px] text-ink-400" suppressHydrationWarning>{relativeMinutes(n.created_at)}</span>
          </>
        );
        return (
          <li key={n.id}>
            {n.link ? (
              <Link href={n.link} onClick={() => onPick?.(n)} className="block rounded-xl px-2 py-3 hover:bg-cream">
                {body}
              </Link>
            ) : (
              <div className="px-2 py-3">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
