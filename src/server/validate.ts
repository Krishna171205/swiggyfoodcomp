import "server-only";
import type { z } from "zod";
import { badRequest } from "./errors";

/** Parse untrusted action input; the first issue becomes a user-facing bad_request. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw badRequest(issue?.message ?? "Some details are invalid.", { path: issue?.path?.join(".") });
  }
  return r.data;
}
