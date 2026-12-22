"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Search } from "lucide-react";

/**
 * Hero search bar. While empty it cycles through real dish names as a hint
 * ("Search “Masala Dosa”"); the hint is decorative, the input keeps its own
 * label, and the rotation stops for people who prefer reduced motion.
 */
export function HeroSearch({ suggestions }: { suggestions: string[] }) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  const hints = suggestions.length ? suggestions : ["biryani", "cold coffee", "momos"];
  const showHint = !value && !focused;

  useEffect(() => {
    if (reduce || !showHint || hints.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % hints.length), 2600);
    return () => clearInterval(t);
  }, [reduce, showHint, hints.length]);

  return (
    <form action="/search" role="search" className="relative flex w-full max-w-xl items-center gap-2 rounded-2xl bg-white p-1.5 pl-4 text-ink-900 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)] ring-1 ring-white/20">
      <Search className="size-5 shrink-0 text-brand-500" aria-hidden />
      <div className="relative min-w-0 flex-1">
        <input
          name="q"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={focused ? "Dish, cuisine or outlet" : ""}
          aria-label="Search dishes, cuisines or outlets"
          autoComplete="off"
          className="w-full bg-transparent py-2.5 text-[15px] outline-none placeholder:text-ink-400"
        />
        {showHint ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden text-[15px] text-ink-400">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={hints[i % hints.length]}
                initial={{ y: 14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -14, opacity: 0 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="block truncate"
              >
                Search “{hints[i % hints.length]}”
              </motion.span>
            </AnimatePresence>
          </span>
        ) : null}
      </div>
      <button type="submit" className="h-11 shrink-0 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-600 active:scale-[0.98]">
        Search
      </button>
    </form>
  );
}
