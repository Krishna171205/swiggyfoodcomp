/** Errors safe to show to the user. Anything else is reported as a generic failure. */
export class AppError extends Error {
  constructor(
    message: string,
    public code: "bad_request" | "not_found" | "forbidden" | "conflict" | "unauthenticated" = "bad_request",
    public data?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what: string) => new AppError(`${what} not found.`, "not_found");
export const forbidden = (msg = "You don't have access to that.") => new AppError(msg, "forbidden");
export const conflict = (msg: string, data?: unknown) => new AppError(msg, "conflict", data);
export const badRequest = (msg: string, data?: unknown) => new AppError(msg, "bad_request", data);

export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw badRequest(msg);
}

/** Postgres unique-violation / check-violation detection across drivers. */
export function pgCode(e: unknown): string | undefined {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code ?? err?.cause?.code;
}
