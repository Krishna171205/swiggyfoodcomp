"use client";

import { toast } from "sonner";
import { Crown } from "lucide-react";
import { cancelMealPassAction, subscribeMealPassAction } from "@/app/actions/student";
import { ConfirmButton } from "@/components/ui/dialog";
import { inr } from "@/lib/money";

export function JoinMealPass({ price, signedIn }: { price: number; signedIn: boolean }) {
  if (!signedIn) return null;
  return (
    <ConfirmButton
      variant="primary"
      size="lg"
      icon={<Crown className="size-4" />}
      title="Start Meal Pass (simulated)"
      description={`This is a concept feature. We'll record a simulated ${inr(price)} payment for 30 days of benefits — no money is charged and nothing renews automatically.`}
      confirmLabel={`Start for ${inr(price)} (simulated)`}
      onConfirm={async () => {
        const r = await subscribeMealPassAction();
        if (!r.ok) {
          toast.error(r.error);
          return false;
        }
        toast.success("Meal Pass active — benefits apply at checkout");
      }}
    >
      Try Meal Pass · {inr(price)}/month
    </ConfirmButton>
  );
}

export function CancelMealPass() {
  return (
    <ConfirmButton
      variant="ghost"
      size="sm"
      title="End your Meal Pass?"
      description="Benefits stop immediately. Because payments are simulated, there is nothing to refund."
      confirmLabel="End Meal Pass"
      confirmVariant="danger"
      onConfirm={async () => {
        const r = await cancelMealPassAction();
        if (!r.ok) {
          toast.error(r.error);
          return false;
        }
        toast.success("Meal Pass ended");
      }}
    >
      End pass
    </ConfirmButton>
  );
}
