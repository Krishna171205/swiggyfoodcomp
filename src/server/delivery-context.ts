import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getActor } from "./auth/session";
import { getDb } from "./db";
import { unreadCount } from "./services/student";
import { ROLE_HOME } from "@/lib/constants";

/** Signed-in delivery partner plus their partner profile, resolved once per request. */
export const deliveryRequest = cache(async () => {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/delivery");
  if (actor.role !== "delivery_partner") redirect(`${ROLE_HOME[actor.role]}?denied=delivery`);
  const db = await getDb();
  const [partner, unread, counts] = await Promise.all([
    db.one<{ is_online: boolean; vehicle_type: string; rating: number; status: string; campus_id: string; campus: string; last_online_at: Date | null; created_at: Date }>(
      `select dp.is_online, dp.vehicle_type, dp.rating, dp.status, dp.campus_id, c.short_name as campus, dp.last_online_at, dp.created_at
         from delivery_partners dp join campuses c on c.id = dp.campus_id where dp.id = $1`,
      [actor.id],
    ),
    unreadCount(db, actor.id),
    db.one<{ offers: number; current: number }>(
      `select count(*) filter (where status = 'assigned') as offers,
              count(*) filter (where status in ('accepted','at_merchant','picked_up','en_route','at_customer')) as current
         from delivery_assignments where partner_id = $1`,
      [actor.id],
    ),
  ]);
  return { actor, db, partner, unread, offers: counts?.offers ?? 0, current: counts?.current ?? 0 };
});
