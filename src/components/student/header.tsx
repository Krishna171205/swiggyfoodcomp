import Link from "next/link";
import { Bell, Search, ShoppingBag, UserRound } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { CampusSelect } from "./campus-select";
import { NavLinks } from "./nav-links";

export function StudentHeader({ signedIn, name, campus, campuses, cartCount, unread }: {
  signedIn: boolean;
  name: string | null;
  campus: { id: string; name: string } | null;
  campuses: { id: string; name: string; short: string }[];
  cartCount: number;
  unread: number;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-sand-dark/60 bg-cream/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="shrink-0" aria-label="Grabbit Campus home">
          <span className="xl:hidden">
            <Logo compact />
          </span>
          <span className="hidden xl:inline">
            <Logo />
          </span>
        </Link>
        <CampusSelect campus={campus} campuses={campuses} />
        <NavLinks signedIn={signedIn} />
        <div className="ml-auto flex items-center gap-1">
          <Link href="/search" className="hidden h-10 items-center gap-2 rounded-xl border border-sand-dark bg-white px-3 text-sm text-ink-400 transition hover:border-ink-300 xl:flex xl:w-56" aria-label="Search">
            <Search className="size-4" /> Search dishes, outlets…
          </Link>
          <Link href="/search" className="grid size-10 place-items-center rounded-xl text-ink-700 hover:bg-white xl:hidden" aria-label="Search">
            <Search className="size-5" />
          </Link>
          {signedIn ? (
            <>
              <Link href="/notifications" className="relative grid size-10 place-items-center rounded-xl text-ink-700 hover:bg-white" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
                <Bell className="size-5" />
                {unread > 0 ? <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold leading-4 text-white">{unread > 9 ? "9+" : unread}</span> : null}
              </Link>
              <Link href="/cart" className="relative hidden size-10 place-items-center rounded-xl text-ink-700 hover:bg-white md:grid" aria-label={`Cart, ${cartCount} items`}>
                <ShoppingBag className="size-5" />
                {cartCount > 0 ? <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-ink-900 px-1 text-[10px] font-bold leading-4 text-white">{cartCount}</span> : null}
              </Link>
              <Link href="/profile" className="hidden items-center gap-2 rounded-xl py-1 pl-1 pr-3 text-sm font-semibold text-ink-800 hover:bg-white md:flex">
                <span className="grid size-8 place-items-center rounded-full bg-brand-100 font-display text-sm text-brand-700">{name?.[0] ?? "S"}</span>
                {name?.split(" ")[0]}
              </Link>
            </>
          ) : (
            <Link href="/login" className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white hover:bg-ink-800">
              <UserRound className="size-4" /> Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
