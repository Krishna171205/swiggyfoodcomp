"use client";

import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/dialog";
import { clearCartAction } from "@/app/actions/student";

export function ClearCartButton() {
  return (
    <ConfirmButton
      variant="ghost"
      size="sm"
      icon={<Trash2 className="size-4" />}
      title="Clear your cart?"
      description="Every item in your cart will be removed."
      confirmLabel="Clear cart"
      confirmVariant="danger"
      onConfirm={async () => {
        const r = await clearCartAction();
        if (r.ok) toast.success("Cart cleared");
        else toast.error(r.error);
      }}
    >
      Clear
    </ConfirmButton>
  );
}
