import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getActor } from "./auth/session";
import { getDb } from "./db";
import { defaultCampusId, listCampuses } from "./services/catalog";
import { cartSummary } from "./services/cart";
import { unreadCount } from "./services/student";

/** Campus + signed-in student for the student app, resolved once per request. */
export const studentContext = cache(async () => {
  const [actor, db, jar] = await Promise.all([getActor(), getDb(), cookies()]);
  const campuses = await listCampuses(db);
  const wanted = actor?.campusId ?? jar.get("gc_campus")?.value ?? null;
  const fallbackId = campuses.some((c) => c.id === wanted) ? null : await defaultCampusId(db);
  const campus = campuses.find((c) => c.id === (wanted && !fallbackId ? wanted : fallbackId)) ?? campuses[0] ?? null;
  const student = actor?.role === "student" ? actor : null;
  const [cart, unread] = student ? await Promise.all([cartSummary(db, student.id), unreadCount(db, student.id)]) : [{ count: 0, outletName: null }, 0];
  return { actor, student, campus, campuses, cart, unread, db };
});
