"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { disconnectSwiggyAction } from "@/app/actions/swiggy";
import { Button } from "@/components/ui/button";

export function DisconnectSwiggyButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await disconnectSwiggyAction();
          if (r.ok) toast.success("Swiggy disconnected", { description: "Your Swiggy tokens were deleted from Grabbit." });
          else toast.error(r.error);
        })
      }
    >
      Disconnect
    </Button>
  );
}
