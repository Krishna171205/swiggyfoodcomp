"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

interface Options<T> {
  success?: string | ((data: T) => string | undefined);
  onSuccess?: (data: T) => void;
  onError?: (r: Extract<ActionResult<T>, { ok: false }>) => boolean | void;
}

/**
 * Call a server action with a pending flag and toast feedback.
 * Returning true from onError suppresses the default error toast.
 */
export function useAction<A extends unknown[], T>(action: (...args: A) => Promise<ActionResult<T>>, opts: Options<T> = {}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { success, onSuccess, onError } = opts;

  const run = useCallback(
    (...args: A) =>
      new Promise<ActionResult<T> | undefined>((resolve) => {
        startTransition(async () => {
          try {
            const r = await action(...args);
            if (r.ok) {
              setError(null);
              const msg = typeof success === "function" ? success(r.data) : (success ?? r.message);
              if (msg) toast.success(msg);
              onSuccess?.(r.data);
            } else {
              setError(r.error);
              if (!onError?.(r)) toast.error(r.error);
            }
            resolve(r);
          } catch {
            const msg = "Couldn't reach the server. Check your connection and try again.";
            setError(msg);
            toast.error(msg);
            resolve(undefined);
          }
        });
      }),
    [action, success, onSuccess, onError],
  );

  return { run, pending, error, setError };
}
