"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

/** Floating "view cart" bar on mobile, like a food app should have. */
export function CartBar({ count, outletName }: { count: number; outletName: string | null }) {
  const path = usePathname();
  const hidden = count === 0 || path.startsWith("/cart") || path.startsWith("/checkout") || path.startsWith("/orders/");
  return (
    <AnimatePresence>
      {hidden ? null : (
        <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="fixed inset-x-3 bottom-[76px] z-40 md:inset-x-auto md:bottom-6 md:right-6 md:w-96">
          <Link href="/cart" className="flex items-center gap-3 rounded-2xl bg-brand-500 px-4 py-3 text-white shadow-brand transition hover:bg-brand-600">
            <span className="grid size-9 place-items-center rounded-xl bg-white/20">
              <ShoppingBag className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">
                {count} item{count === 1 ? "" : "s"} in cart
              </span>
              {outletName ? <span className="block truncate text-xs text-white/80">from {outletName}</span> : null}
            </span>
            <span className="flex items-center text-sm font-bold">
              View cart <ChevronRight className="size-4" />
            </span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
