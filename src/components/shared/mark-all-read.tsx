"use client";

import { CheckCheck } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/student";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";

export function MarkAllRead({ disabled }: { disabled: boolean }) {
  const { run, pending } = useAction(markNotificationsReadAction, { success: "All caught up" });
  return (
    <Button variant="outline" size="sm" icon={<CheckCheck className="size-4" />} disabled={disabled} loading={pending} onClick={() => run(null)}>
      Mark all read
    </Button>
  );
}
