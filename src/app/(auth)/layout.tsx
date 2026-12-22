import Link from "next/link";
import { ConceptBanner } from "@/components/shared/concept-banner";
import { Logo } from "@/components/shared/logo";
import { FoodImage } from "@/components/shared/food-image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <ConceptBanner />
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        <aside className="relative hidden overflow-hidden bg-ink-900 lg:block">
          <div className="absolute inset-0 grid grid-cols-3 gap-3 p-3 opacity-90">
            {["chicken-biryani", "masala-dosa", "cold-brew", "double-smash-burger", "veg-momos", "margherita", "paneer-tikka", "brownie-sundae", "chickpea-salad"].map((n, i) => (
              <FoodImage key={n} src={`/images/food/${n}.jpg`} alt="" sizes="20vw" className={i % 2 ? "translate-y-8" : ""} priority />
            ))}
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/70 to-ink-900/20" />
          <div className="absolute inset-x-0 bottom-0 p-12 text-white">
            <Logo tone="light" />
            <h1 className="mt-8 max-w-md font-display text-4xl font-semibold leading-tight text-balance">
              Your campus food. Your time. <span className="text-brand-400">Zero unnecessary waiting.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm text-white/70">
              Pre-order from campus outlets, pick a pickup slot that fits between classes, skip the counter queue with a QR token — or get it delivered to your hostel.
            </p>
          </div>
        </aside>
        <main className="flex flex-col px-5 py-8 sm:px-10">
          <div className="lg:hidden">
            <Link href="/" aria-label="Grabbit Campus home">
              <Logo />
            </Link>
          </div>
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
