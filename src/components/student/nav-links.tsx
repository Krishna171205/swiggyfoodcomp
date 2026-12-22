"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/campus-cravings", label: "Cravings" },
  { href: "/orders", label: "Orders", auth: true },
  { href: "/rewards", label: "Meal Pass", auth: true },
];

export function NavLinks({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  return (
    <nav className="ml-2 hidden items-center gap-0.5 md:flex" aria-label="Main">
      {LINKS.filter((l) => signedIn || !l.auth).map((l) => {
        const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={cn("whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-colors", on ? "bg-white text-ink-900 shadow-card" : "text-ink-500 hover:text-ink-900")}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
