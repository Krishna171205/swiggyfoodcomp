"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="grid min-h-[70dvh] place-items-center px-6 text-center">
      <div>
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-50 text-nonveg"><TriangleAlert className="size-7" /></span>
        <h1 className="mt-4 font-display text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-1 max-w-sm text-ink-500">This screen hit an unexpected error. Your data is safe — try again, or head back home.</p>
        {error.digest ? <p className="mt-2 font-mono text-xs text-ink-400">Ref {error.digest}</p> : null}
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/" className={buttonClass("outline")}>Home</Link>
        </div>
      </div>
    </main>
  );
}
