"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { addToCartAction } from "@/app/actions/student";
import type { AddToCartInput } from "@/server/services/cart";
import { Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/**
 * Add-to-cart with the one-outlet rule: if the cart holds another outlet's
 * items, explain and offer to start a new cart.
 */
export function useAddToCart() {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [conflict, setConflict] = useState<{ input: AddToCartInput; current: string; next: string; done?: () => void } | null>(null);

  const add = (input: AddToCartInput, done?: () => void) =>
    start(async () => {
      const r = await addToCartAction(input);
      if (r.ok) {
        toast.success("Added to cart", { description: `${r.data.count} item${r.data.count === 1 ? "" : "s"} from ${r.data.outletName}`, duration: 1800 });
        done?.();
        return;
      }
      if (r.code === "unauthenticated") {
        router.push(`/login?next=${encodeURIComponent(path)}`);
        return;
      }
      const d = r.data as { reason?: string; currentOutlet?: string; newOutlet?: string } | undefined;
      if (r.code === "conflict" && d?.reason === "different_outlet") {
        setConflict({ input, current: d.currentOutlet ?? "another outlet", next: d.newOutlet ?? "this outlet", done });
        return;
      }
      toast.error(r.error);
    });

  const dialog = (
    <Modal
      open={Boolean(conflict)}
      onOpenChange={(o) => !o && setConflict(null)}
      title="Start a new cart?"
      description={conflict ? `Your cart has items from ${conflict.current}. Orders are prepared by one outlet at a time, so adding from ${conflict.next} will clear it.` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => setConflict(null)}>
            Keep current cart
          </Button>
          <Button
            loading={pending}
            onClick={() => {
              if (!conflict) return;
              const c = conflict;
              setConflict(null);
              add({ ...c.input, replaceCart: true }, c.done);
            }}
          >
            Clear &amp; add
          </Button>
        </>
      }
    />
  );

  return { add, pending, dialog };
}
