import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * "Not found" state rendered in place by detail pages (orders, outlets, jobs,
 * menu items). Those routes stream behind a loading skeleton, so the response
 * has already started with a 200; rendering this panel directly gives the same
 * result as notFound() without tripping React's dev-only timing bug on aborted
 * streams. The whole app is marked noindex, so search engines are unaffected.
 */
export function NotFoundPanel({
  title = "We couldn't find that",
  body = "The page, order or outlet may have moved, or you may not have access to it.",
  href = "/",
  cta = "Go home",
  className,
}: { title?: string; body?: string; href?: string; cta?: string; className?: string }) {
  return (
    <div className={cn("grid min-h-[60dvh] place-items-center px-6 text-center", className)} role="status">
      <div className="animate-rise">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><SearchX className="size-7" aria-hidden /></span>
        <h1 className="mt-4 font-display text-2xl font-semibold">{title}</h1>
        <p className="mx-auto mt-1 max-w-sm text-ink-500">{body}</p>
        <Link href={href} className={buttonClass("primary", "md", "mt-5")}>{cta}</Link>
      </div>
    </div>
  );
}
