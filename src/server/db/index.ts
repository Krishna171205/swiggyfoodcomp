import fs from "node:fs";
import path from "node:path";

/**
 * Database access.
 *
 *   DATABASE_URL set  -> node-postgres pool against Supabase Postgres
 *   otherwise         -> PGlite: a real PostgreSQL (WASM) persisted to .data/
 *
 * Both run the same SQL migrations in supabase/migrations, including RLS.
 * All business logic talks to the `Db` interface below, so it never knows
 * which one it is using.
 */

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T = Row>(sql: string, params?: unknown[]): Promise<T | null>;
}

export interface Db extends Queryable {
  kind: "pglite" | "postgres";
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

const NUMERIC = 1700;
const INT8 = 20;

function withOne(query: Queryable["query"]): Queryable {
  return {
    query,
    async one<T = Row>(sql: string, params?: unknown[]) {
      const rows = await query<T>(sql, params);
      return rows[0] ?? null;
    },
  };
}

// ---------------------------------------------------------------------
// PGlite (local demo database)
// ---------------------------------------------------------------------
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  // One options object: PGlite ignores the second argument when dataDir is undefined (in-memory).
  const pg = new PGlite({
    ...(dataDir ? { dataDir } : {}),
    parsers: {
      [NUMERIC]: (v: string) => Number(v),
      [INT8]: (v: string) => Number(v),
    },
  });
  await pg.waitReady;
  const q = async <T,>(sql: string, params?: unknown[]) => (await pg.query<T>(sql, params as unknown[])).rows;
  const base = withOne(q as Queryable["query"]);
  return {
    kind: "pglite",
    ...base,
    async tx(fn) {
      return pg.transaction(async (t) => fn(withOne((async <T,>(sql: string, params?: unknown[]) => (await t.query<T>(sql, params as unknown[])).rows) as Queryable["query"])));
    },
    async exec(sql) {
      await pg.exec(sql);
    },
    async close() {
      await pg.close();
    },
  };
}

// ---------------------------------------------------------------------
// node-postgres (Supabase)
// ---------------------------------------------------------------------
async function createPostgresDb(url: string): Promise<Db> {
  const pgMod = await import("pg");
  const pg = (pgMod as unknown as { default?: typeof pgMod }).default ?? pgMod;
  pg.types.setTypeParser(NUMERIC, (v: string) => Number(v));
  pg.types.setTypeParser(INT8, (v: string) => Number(v));
  const local = /localhost|127\.0\.0\.1/.test(url);
  const pool = new pg.Pool({ connectionString: url, max: 5, ssl: local ? undefined : { rejectUnauthorized: false } });
  const q = async <T,>(sql: string, params?: unknown[]) => (await pool.query(sql, params as unknown[])).rows as T[];
  return {
    kind: "postgres",
    ...withOne(q as Queryable["query"]),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn(withOne((async <T,>(sql: string, params?: unknown[]) => (await client.query(sql, params as unknown[])).rows as T[]) as Queryable["query"]));
        await client.query("commit");
        return result;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
    },
  };
}

// ---------------------------------------------------------------------
// Migrations
// ---------------------------------------------------------------------
function projectRoot(): string {
  return process.cwd();
}

export function migrationFiles(): { name: string; sql: string }[] {
  const dir = path.join(projectRoot(), "supabase", "migrations");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: fs.readFileSync(path.join(dir, name), "utf8") }));
}

export async function runMigrations(db: Db, opts: { log?: (m: string) => void } = {}): Promise<string[]> {
  if (db.kind === "pglite") {
    await db.exec(fs.readFileSync(path.join(projectRoot(), "src", "server", "db", "local-supabase-shim.sql"), "utf8"));
  }
  await db.exec(`create table if not exists public._grabbit_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await db.query<{ name: string }>(`select name from public._grabbit_migrations`)).map((r) => r.name));
  const applied: string[] = [];
  for (const m of migrationFiles()) {
    if (done.has(m.name)) continue;
    opts.log?.(`applying ${m.name}`);
    // Each migration is atomic. Multi-statement SQL runs through the simple
    // query protocol (exec), so wrap it in an explicit transaction block.
    const name = m.name.replace(/'/g, "''");
    try {
      await db.exec(`begin;\n${m.sql}\n;insert into public._grabbit_migrations(name) values ('${name}');\ncommit;`);
    } catch (e) {
      await db.exec("rollback").catch(() => {});
      throw new Error(`Migration ${m.name} failed: ${(e as Error).message}`);
    }
    applied.push(m.name);
  }
  return applied;
}

// ---------------------------------------------------------------------
// Singleton
// ---------------------------------------------------------------------
type GlobalDb = { promise?: Promise<Db>; override?: Db; schemaSig?: string };
const g = globalThis as unknown as { __grabbitDb?: GlobalDb };
g.__grabbitDb ??= {};

export const isSupabaseDb = () => Boolean(process.env.DATABASE_URL);

export function localDataDir(): string {
  if (process.env.PGLITE_DATA_DIR) return process.env.PGLITE_DATA_DIR;
  // Serverless file systems are read-only except /tmp (demo data then resets on cold start).
  if (process.env.VERCEL) return "/tmp/grabbit-pglite";
  return path.join(projectRoot(), ".data", "pglite");
}

async function init(): Promise<Db> {
  if (process.env.DATABASE_URL) return createPostgresDb(process.env.DATABASE_URL);
  const db = await createPgliteDb(localDataDir());
  await runMigrations(db);
  const { seedIfEmpty } = await import("../seed");
  await seedIfEmpty(db);
  return db;
}

function migrationSignature(): string {
  try {
    return fs.readdirSync(path.join(projectRoot(), "supabase", "migrations")).filter((f) => f.endsWith(".sql")).sort().join("|");
  } catch {
    return "";
  }
}

export function getDb(): Promise<Db> {
  const s = g.__grabbitDb!;
  if (s.override) return Promise.resolve(s.override);
  if (!s.promise) {
    s.schemaSig = migrationSignature();
    s.promise = init().catch((e) => {
      s.promise = undefined;
      throw e;
    });
  }
  // `next dev` keeps this singleton across reloads: apply migration files added
  // after it started (local PGlite only). One run at a time; production and
  // Supabase deployments migrate explicitly.
  if (process.env.NODE_ENV === "development" && !process.env.DATABASE_URL) {
    const sig = migrationSignature();
    if (sig !== s.schemaSig) {
      s.schemaSig = sig;
      const base = s.promise;
      s.promise = base.then(async (db) => {
        await runMigrations(db);
        return db;
      });
      s.promise.catch(() => {
        s.schemaSig = undefined;
        s.promise = base;
      });
    }
  }
  return s.promise;
}

/** Tests inject an in-memory database. */
export function setDbForTesting(db: Db | undefined) {
  g.__grabbitDb!.override = db;
}

/**
 * Run `fn` as an authenticated end user with RLS enforced, exactly like a
 * Supabase client request: role `authenticated`, JWT subject = userId.
 */
export async function asUser<T>(db: Db, userId: string | null, fn: (q: Queryable) => Promise<T>): Promise<T> {
  return db.tx(async (q) => {
    if (userId) await q.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await q.query(userId ? `set local role authenticated` : `set local role anon`);
    return fn(q);
  });
}
