import { getDb, type Queryable } from "../db";

export type After = (effect: () => void | Promise<void>) => void;

/**
 * Run business logic in one database transaction. Side effects registered
 * with `after` (live events) run only once the transaction has committed,
 * so no browser ever hears about a change that was rolled back.
 */
export async function transaction<T>(fn: (q: Queryable, after: After) => Promise<T>): Promise<T> {
  const db = await getDb();
  const effects: (() => void | Promise<void>)[] = [];
  const result = await db.tx((q) => fn(q, (e) => effects.push(e)));
  for (const e of effects) {
    try {
      await e();
    } catch (err) {
      console.error("[grabbit] post-commit effect failed", err);
    }
  }
  return result;
}

/** Read-only access without a transaction. */
export async function read<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
  const db = await getDb();
  return fn(db);
}
