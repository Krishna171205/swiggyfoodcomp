import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BellOff } from "lucide-react";
import { studentContext } from "@/server/student-context";
import { listNotifications } from "@/server/services/student";
import { NotificationList } from "@/components/shared/notification-bell";
import { MarkAllRead } from "@/components/shared/mark-all-read";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const ctx = await studentContext();
  if (!ctx.student) redirect("/login?next=/notifications");
  const items = await listNotifications(ctx.db, ctx.student.id, 60);
  const unread = items.filter((i) => !i.read_at).length;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Notifications</h1>
        <MarkAllRead disabled={unread === 0} />
      </div>
      {items.length ? (
        <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white px-4 py-1 shadow-card">
          <NotificationList items={items} />
        </div>
      ) : (
        <EmptyState icon={<BellOff />} title="Nothing yet" body="Order updates, offers and poll results will appear here." />
      )}
      <p className="text-center text-xs text-ink-400">In-app only. Email, SMS and push delivery are not connected in this prototype.</p>
    </div>
  );
}
