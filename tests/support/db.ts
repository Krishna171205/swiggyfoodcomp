import { createPgliteDb, runMigrations, setDbForTesting, type Db } from "@/server/db";
import { seed } from "@/server/seed";
import type { Actor } from "@/server/actor";

/** Fresh in-memory Postgres (PGlite) with migrations + full demo seed, wired into the service layer. */
export async function freshDb(): Promise<Db> {
  const db = await createPgliteDb();
  await runMigrations(db);
  await seed(db);
  setDbForTesting(db);
  return db;
}

export async function actorByEmail(db: Db, email: string): Promise<Actor> {
  const p = await db.one<{ id: string; role: Actor["role"]; email: string; full_name: string; campus_id: string | null }>(
    `select id, role, email, full_name, campus_id from profiles where email = $1`,
    [email],
  );
  if (!p) throw new Error(`No profile ${email}`);
  return { id: p.id, role: p.role, email: p.email, fullName: p.full_name, campusId: p.campus_id };
}

export const key = () => `test-${crypto.randomUUID()}`;
