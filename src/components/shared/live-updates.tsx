"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface LiveMessage {
  type: string;
  title?: string;
  body?: string;
  link?: string;
  toast?: boolean;
}

/**
 * Keeps every open screen current:
 *  1. Server-Sent Events from /api/events (instant, same server instance).
 *  2. Supabase Realtime on notifications/orders when Supabase is configured
 *     (works across serverless instances; rows are RLS-filtered).
 *  3. Polling fallback while the tab is visible.
 * Every signal just re-renders the current route with fresh server data.
 */
export function LiveUpdates({ userId, supabaseUrl, supabaseAnonKey }: { userId: string; supabaseUrl?: string; supabaseAnonKey?: string }) {
  const router = useRouter();

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let sseOpen = false;
    let disposed = false;
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => router.refresh(), 300);
    };
    const show = (m: LiveMessage) => {
      if (m.toast && m.title) {
        toast(m.title, {
          description: m.body,
          action: m.link ? { label: "View", onClick: () => router.push(m.link!) } : undefined,
        });
      }
      refresh();
    };

    const es = new EventSource("/api/events");
    es.onopen = () => {
      sseOpen = true;
    };
    es.onerror = () => {
      sseOpen = false;
    };
    es.onmessage = (ev) => {
      try {
        show(JSON.parse(ev.data) as LiveMessage);
      } catch {
        /* ignore malformed frames */
      }
    };

    // Fallback polling: fast when the live stream is down, slow safety net otherwise.
    let ticks = 0;
    const poll = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      ticks++;
      if (!sseOpen || ticks % 6 === 0) router.refresh();
    }, 10_000);

    let removeChannel: (() => void) | undefined;
    if (supabaseUrl && supabaseAnonKey) {
      void import("@supabase/ssr").then(({ createBrowserClient }) => {
        if (disposed) return;
        const sb = createBrowserClient(supabaseUrl, supabaseAnonKey);
        const channel = sb
          .channel(`live-${userId}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (p) => {
            const n = p.new as { title?: string; body?: string; link?: string };
            show({ type: "notification", title: n.title, body: n.body, link: n.link, toast: !sseOpen });
          })
          .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, refresh)
          .on("postgres_changes", { event: "*", schema: "public", table: "delivery_assignments" }, refresh)
          .subscribe();
        removeChannel = () => void sb.removeChannel(channel);
      });
    }

    return () => {
      disposed = true;
      clearTimeout(refreshTimer);
      clearInterval(poll);
      es.close();
      removeChannel?.();
    };
  }, [router, userId, supabaseUrl, supabaseAnonKey]);

  return null;
}
