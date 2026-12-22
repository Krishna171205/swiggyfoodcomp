import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActor } from "./auth/session";
import { getDb } from "./db";
import { merchantContext } from "./services/merchant";
import { unreadCount } from "./services/student";
import { ROLE_HOME } from "@/lib/constants";

export const OUTLET_COOKIE = "gc_outlet";

/**
 * Signed-in merchant (or admin) plus the outlet they're working on, resolved
 * once per request. Anyone else is sent to their own home.
 */
export const merchantRequest = cache(async () => {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/merchant");
  if (actor.role !== "merchant" && actor.role !== "admin") redirect(`${ROLE_HOME[actor.role]}?denied=merchant`);
  const [db, jar] = await Promise.all([getDb(), cookies()]);
  const ctx = await merchantContext(db, actor);
  const wanted = jar.get(OUTLET_COOKIE)?.value;
  const outlet = ctx.outlets.find((o) => o.id === wanted) ?? ctx.outlets[0] ?? null;
  const unread = await unreadCount(db, actor.id);
  return { actor, db, outlets: ctx.outlets, application: ctx.application, outlet, unread };
});

/** For pages that need an outlet: returns it or renders nothing useful without one. */
export async function requireOutlet() {
  const m = await merchantRequest();
  if (!m.outlet) redirect("/merchant");
  return { ...m, outlet: m.outlet };
}
