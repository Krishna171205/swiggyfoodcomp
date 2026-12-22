import "server-only";
import { refresh } from "next/cache";
import { AppError } from "./errors";
import type { ActionResult } from "@/lib/action-result";

/**
 * Wrap a server action: turn AppErrors into user-safe results, hide
 * everything else behind a generic message (logged on the server), and
 * refresh the client router on success so every view re-renders with
 * fresh data.
 */
export async function run<T>(fn: () => Promise<T>, opts: { refresh?: boolean; message?: string } = {}): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    if (opts.refresh !== false) refresh();
    return { ok: true, data, message: opts.message };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code, data: e.data };
    // Let Next handle its own control-flow errors (redirect / notFound).
    if (e && typeof e === "object" && "digest" in e && typeof (e as { digest: unknown }).digest === "string" && /NEXT_(REDIRECT|HTTP_ERROR)/.test((e as { digest: string }).digest)) throw e;
    console.error("[grabbit] action failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
export const optStr = (fd: FormData, k: string) => {
  const v = str(fd, k).trim();
  return v ? v : null;
};
export const num = (fd: FormData, k: string) => {
  const v = Number(str(fd, k));
  return Number.isFinite(v) ? v : NaN;
};
export const bool = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return v === "on" || v === "true" || v === "1";
};
