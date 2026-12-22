"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, Flame, ReceiptText, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { NavPending } from "@/components/shared/nav-pending";

export function BottomNav({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  // Checkout is a focused flow with its own sticky pay bar.
  if (path.startsWith("/checkout")) return null;
  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/campus-cravings", label: "Cravings", icon: Flame },
    { href: signedIn ? "/orders" : "/login?next=/orders", label: "Orders", icon: ReceiptText, match: "/orders" },
    { href: signedIn ? "/profile" : "/login?next=/profile", label: signedIn ? "Profile" : "Sign in", icon: UserRound, match: "/profile" },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-sand-dark/70 bg-white/95 pb-safe backdrop-blur md:hidden" aria-label="Main">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {items.map((it) => {
          const m = it.match ?? it.href;
          const on = m === "/" ? path === "/" : path.startsWith(m);
          return (
            <li key={it.label}>
              <Link href={it.href} className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition-colors active:scale-95", on ? "text-brand-600" : "text-ink-400 hover:text-ink-600")} aria-current={on ? "page" : undefined}>
                <NavPending variant="bar" />
                {on ? <span aria-hidden className="absolute left-1/2 top-0 h-[3px] w-8 -translate-x-1/2 rounded-b-full bg-brand-500" /> : null}
                <it.icon className={cn("size-[22px]", on && "fill-brand-100")} strokeWidth={on ? 2.4 : 2} />
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
