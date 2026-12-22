import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getActor } from "./auth/session";
import { getDb } from "./db";
import { adminCounters } from "./services/admin";
import { unreadCount } from "./services/student";
import { ROLE_HOME } from "@/lib/constants";

/** Signed-in admin, resolved once per request. Everyone else goes to their own home. */
export const adminRequest = cache(async () => {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/admin");
  if (actor.role !== "admin") redirect(`${ROLE_HOME[actor.role]}?denied=admin`);
  const db = await getDb();
  const [counters, unread] = await Promise.all([adminCounters(db), unreadCount(db, actor.id)]);
  return { actor, db, counters, unread };
});
