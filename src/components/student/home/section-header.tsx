import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Editorial section heading for the home page: eyebrow, display title, optional "See all" pill. */
export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  href,
  cta = "See all",
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  href?: string;
  cta?: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-5 flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">{eyebrow}</p> : null}
        <h2 className="mt-1 font-display text-[22px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[26px]">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-ink-500">{subtitle}</p> : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="group inline-flex shrink-0 items-center gap-1 rounded-full border border-sand-dark bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-700 shadow-sm transition hover:border-ink-300 hover:text-ink-900"
        >
          {cta} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
