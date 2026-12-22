/** Result of a server action. Errors are user-safe messages only. */
export type ActionResult<T = undefined> = { ok: true; data: T; message?: string } | { ok: false; error: string; code?: string; data?: unknown };
