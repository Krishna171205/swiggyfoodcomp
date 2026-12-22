import { afterEach, describe, expect, it } from "vitest";
import { createPgliteDb, runMigrations, type Db } from "@/server/db";
import { seed } from "@/server/seed";

/**
 * On Vercel without DATABASE_URL every serverless instance seeds its own PGlite
 * copy. Those copies must share ids, or a session minted on one instance is
 * unknown to the next (sign-in "randomly" drops).
 */
async function seeded(): Promise<Db> {
  const db = await createPgliteDb();
  await runMigrations(db);
  await seed(db);
  return db;
}

const PEOPLE = `select id, email from profiles order by email`;
const OUTLETS = `select id, slug from outlets order by slug`;
const ITEMS = `select id from menu_items order by id`;

describe("demo seed ids", () => {
  afterEach(() => {
    delete process.env.VERCEL;
  });

  it("match across instances on a serverless demo", async () => {
    process.env.VERCEL = "1";
    const a = await seeded();
    const b = await seeded();
    expect(await a.query(PEOPLE)).toEqual(await b.query(PEOPLE));
    expect(await a.query(OUTLETS)).toEqual(await b.query(OUTLETS));
    expect(await a.query(ITEMS)).toEqual(await b.query(ITEMS));
  });

  it("stay random locally", async () => {
    const a = await seeded();
    const b = await seeded();
    expect(await a.query(PEOPLE)).not.toEqual(await b.query(PEOPLE));
  });
});
