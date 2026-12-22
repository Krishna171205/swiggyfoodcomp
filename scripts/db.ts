/**
 * Database CLI for Grabbit Campus.
 *
 *   npm run db:migrate            apply supabase/migrations/*.sql (idempotent)
 *   npm run db:seed               migrate, then seed demo data if the database is empty
 *   npm run db:reset -- --yes     wipe app data and re-seed the demo (asks for --yes)
 *
 * Target database:
 *   DATABASE_URL set  -> that Postgres (e.g. Supabase). Demo users are created in
 *                        Supabase Auth with SUPABASE_SERVICE_ROLE_KEY.
 *   otherwise         -> the local PGlite demo database in .data/pglite
 *                        (or PGLITE_DATA_DIR). Stop `npm run dev` first: PGlite
 *                        allows one process at a time.
 *
 * Reads .env.local and .env from the project root when present; variables
 * already set in the shell win.
 */
import fs from "node:fs";
import path from "node:path";
import { createPgliteDb, localDataDir, runMigrations, type Db } from "../src/server/db";
import { resetDemoData, seed } from "../src/server/seed";
import { supabaseAuthUserFactory } from "../src/server/seed/supabase-auth";

for (const file of [".env.local", ".env"]) {
  const p = path.join(process.cwd(), file);
  if (fs.existsSync(p)) process.loadEnvFile(p);
}

const command = process.argv[2];
const flags = new Set(process.argv.slice(3));
const log = (m: string) => console.log(`  ${m}`);

async function openDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Reuse the app's pool setup (SSL for remote hosts, numeric parsing).
    const { getDb } = await import("../src/server/db");
    console.log(`Database: Postgres at ${new URL(url).host}`);
    return getDb();
  }
  const dir = localDataDir();
  console.log(`Database: local PGlite at ${dir}`);
  return createPgliteDb(dir);
}

function supabaseAuth() {
  if (!process.env.DATABASE_URL) return undefined;
  // profiles.id references auth.users, so Supabase needs real Auth users.
  return supabaseAuthUserFactory();
}

async function main() {
  if (!["migrate", "seed", "reset"].includes(command ?? "")) {
    console.log("Usage: tsx scripts/db.ts <migrate|seed|reset> [--yes]");
    process.exitCode = 1;
    return;
  }
  if (command === "reset" && !flags.has("--yes")) {
    console.log("This deletes every order, user profile, outlet and setting in the target database and re-seeds the demo.");
    console.log("Run again with --yes to continue:  npm run db:reset -- --yes");
    process.exitCode = 1;
    return;
  }

  const db = await openDb();
  try {
    const applied = await runMigrations(db, { log });
    console.log(applied.length ? `Migrations applied: ${applied.join(", ")}` : "Migrations: up to date");
    if (command === "migrate") return;

    if (command === "seed") {
      const r = await db.one<{ c: number }>(`select count(*)::int as c from public.campuses`);
      if (r && r.c > 0) {
        console.log("Seed skipped: the database already has data. Use `npm run db:reset -- --yes` to start over.");
        return;
      }
      await seed(db, { createAuthUser: supabaseAuth(), log });
      console.log("Demo data seeded.");
      return;
    }

    await resetDemoData(db, { createAuthUser: supabaseAuth(), keepAuthUsers: true });
    await db.query(
      `insert into public.audit_logs (actor_id, actor_role, action, entity_type, metadata) values (null, 'system', 'demo.reset', 'platform', $1::jsonb)`,
      [JSON.stringify({ source: "scripts/db.ts" })],
    );
    console.log("Demo data reset.");
  } finally {
    await db.close();
  }
}

main().catch((e: unknown) => {
  console.error(`\nFailed: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
