import Link from "next/link";
import { ChevronRight, FlaskConical } from "lucide-react";

/**
 * Always-visible honesty strip: this is a concept prototype on demo data.
 * Phones get a one-line version (it used to wrap to three lines and push the
 * app below the fold): the whole strip links to the About page, and checkout
 * labels every payment method "(simulated)". Both say "not an official Swiggy service".
 */
export function ConceptBanner() {
  return (
    <div className="bg-ink-900 text-[11px] text-white/80 sm:text-xs">
      <Link href="/about" className="flex items-center justify-center gap-1 whitespace-nowrap px-2 py-1.5 sm:hidden" aria-label="Concept demo, not an official Swiggy service. About this prototype">
        <FlaskConical className="size-3.5 shrink-0 text-brand-400" aria-hidden />
        <span className="truncate">
          Concept demo · <strong className="font-semibold text-white">not an official Swiggy service</strong>
        </span>
        <ChevronRight className="size-3.5 shrink-0 text-brand-300" aria-hidden />
      </Link>
      <div className="mx-auto hidden max-w-7xl items-center justify-center gap-2 px-4 py-1.5 text-center sm:flex">
        <FlaskConical className="size-3.5 shrink-0 text-brand-400" aria-hidden />
        <span>
          Independent concept prototype for the Swiggy Innovation Challenge — <strong className="font-semibold text-white">not an official Swiggy service</strong>. Outlets are fictional demo data; payments are simulated.{" "}
          <Link href="/about" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Learn more
          </Link>
        </span>
      </div>
    </div>
  );
}
