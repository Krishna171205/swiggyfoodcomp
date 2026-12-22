import { redirect } from "next/navigation";
import { studentContext } from "@/server/student-context";
import { ROLE_HOME } from "@/lib/constants";
import { ConceptBanner } from "@/components/shared/concept-banner";
import { StudentHeader } from "@/components/student/header";
import { BottomNav } from "@/components/student/bottom-nav";
import { CartBar } from "@/components/student/cart-bar";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const ctx = await studentContext();
  // Each role has its own app; staff accounts land in their dashboards.
  if (ctx.actor && ctx.actor.role !== "student") redirect(ROLE_HOME[ctx.actor.role]);
  return (
    <div className="flex min-h-dvh flex-col">
      <ConceptBanner />
      <StudentHeader
        signedIn={Boolean(ctx.student)}
        name={ctx.student?.fullName ?? null}
        campus={ctx.campus ? { id: ctx.campus.id, name: ctx.campus.short_name } : null}
        campuses={ctx.campuses.map((c) => ({ id: c.id, name: c.name, short: c.short_name }))}
        cartCount={ctx.cart.count}
        unread={ctx.unread}
      />
      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 overflow-x-clip px-4 pb-36 pt-4 sm:px-6 md:pb-16">{children}</main>
      <CartBar count={ctx.cart.count} outletName={ctx.cart.outletName} />
      <BottomNav signedIn={Boolean(ctx.student)} />
    </div>
  );
}
