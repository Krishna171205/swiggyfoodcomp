"use client";

import { useState } from "react";
import { Check, Percent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { reviewMerchantAction, setCommissionAction } from "@/app/actions/admin";

const REJECT_REASONS = ["Incomplete documents", "Location not available on campus", "Duplicate application", "Food safety requirements not met", "Other"] as const;
const SUSPEND_REASONS = ["Repeated late orders", "Food safety complaint under review", "Pricing or policy violation", "Requested by the merchant", "Other"] as const;

export function MerchantActions({ id, name, status, commission }: { id: string; name: string; status: string; commission: number }) {
  const review = useAction(reviewMerchantAction);
  const ok = async (d: "approve" | "reject" | "suspend" | "reactivate", reason?: string) => (await review.run(id, d, reason ?? null))?.ok ?? false;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "pending" || status === "rejected" ? (
        <ConfirmButton
          size="sm"
          variant="success"
          icon={<Check />}
          title={`Approve ${name}?`}
          description="Its outlet goes live for students, the owner gets merchant access, and they're notified."
          confirmLabel="Approve"
          confirmVariant="success"
          onConfirm={() => ok("approve")}
        >
          Approve
        </ConfirmButton>
      ) : null}
      {status === "pending" ? (
        <ConfirmButton size="sm" variant="outline" icon={<X />} title={`Reject ${name}?`} description="The applicant sees this reason." reason="required" reasonOptions={REJECT_REASONS} confirmLabel="Reject application" confirmVariant="danger" onConfirm={(r) => ok("reject", r)}>
          Reject
        </ConfirmButton>
      ) : null}
      {status === "approved" ? (
        <ConfirmButton size="sm" variant="outline" className="text-red-600" title={`Suspend ${name}?`} description="All its outlets are hidden from students immediately. Orders already placed can still be completed." reason="required" reasonOptions={SUSPEND_REASONS} confirmLabel="Suspend" confirmVariant="danger" onConfirm={(r) => ok("suspend", r)}>
          Suspend
        </ConfirmButton>
      ) : null}
      {status === "suspended" ? (
        <ConfirmButton size="sm" variant="success" title={`Reactivate ${name}?`} description="Its outlets become visible to students again." confirmLabel="Reactivate" confirmVariant="success" onConfirm={() => ok("reactivate")}>
          Reactivate
        </ConfirmButton>
      ) : null}
      <CommissionButton id={id} name={name} commission={commission} />
    </div>
  );
}

function CommissionButton({ id, name, commission }: { id: string; name: string; commission: number }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(commission));
  const act = useAction(setCommissionAction, { onSuccess: () => setOpen(false) });
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 50;
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Percent />} onClick={() => { setValue(String(commission)); setOpen(true); }}>Commission {commission}%</Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={`Commission for ${name}`}
        description="Share of food value the platform keeps. It changes revenue estimates for future and past reports; no real payouts happen in this prototype."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={act.pending} disabled={!valid} onClick={() => act.run(id, n)}>Save</Button>
          </>
        }
      >
        <Field label="Commission (%)" htmlFor={`com-${id}`} error={valid ? null : "Enter 0–50."}>
          <Input id={`com-${id}`} type="number" min={0} max={50} step={0.5} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
}
