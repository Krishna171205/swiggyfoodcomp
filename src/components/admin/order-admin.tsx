"use client";

import { useState } from "react";
import { Check, HandCoins, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { adminOrderTransitionAction, decideRefundAction, issueRefundAction, resolveTicketAction } from "@/app/actions/admin";
import type { OrderStatus } from "@/lib/constants";
import { inr } from "@/lib/money";

const ADMIN_CANCEL_REASONS = ["Outlet unable to fulfil", "Duplicate order", "Student requested via support", "Delivery could not be completed", "Suspected misuse", "Other"] as const;

/** Buttons for the transitions an admin may make. Verified steps (QR handover, delivery OTP) are never offered as buttons. */
export function AdminOrderActions({ orderId, status, fulfilment, size = "sm" }: { orderId: string; status: OrderStatus; fulfilment: "pickup" | "delivery"; size?: "xs" | "sm" }) {
  const act = useAction(adminOrderTransitionAction);
  const go = async (to: OrderStatus, reason?: string) => (await act.run(orderId, to, reason ?? null))?.ok ?? false;
  const step: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
    placed: { to: "accepted", label: "Accept for outlet" },
    accepted: { to: "preparing", label: "Mark preparing" },
    preparing: { to: "ready", label: "Mark ready" },
  };
  const next = step[status];
  if (status === "completed" || status === "cancelled") return null;
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {next ? (
        <ConfirmButton size={size} variant="outline" title={`${next.label}?`} description="You're acting on the outlet's behalf. The change is audited and everyone involved is notified." confirmLabel={next.label} onConfirm={() => go(next.to)}>
          {next.label}
        </ConfirmButton>
      ) : null}
      {status === "ready" ? (
        <span className="self-center text-xs text-ink-500">{fulfilment === "pickup" ? "Completes when the counter scans the student's QR." : "Goes out when the partner's pickup code is verified."}</span>
      ) : null}
      {status === "out_for_delivery" ? <span className="self-center text-xs text-ink-500">Completes when the partner verifies the student&apos;s OTP.</span> : null}
      <ConfirmButton
        size={size}
        variant="ghost"
        className="text-red-600 hover:bg-red-50"
        title="Cancel this order?"
        description="The slot is released, coins are returned and a paid order gets an automatic simulated refund."
        reason="required"
        reasonOptions={ADMIN_CANCEL_REASONS}
        confirmLabel="Cancel order"
        confirmVariant="danger"
        onConfirm={(r) => go("cancelled", r)}
      >
        Cancel
      </ConfirmButton>
    </div>
  );
}

export function RefundDecision({ refundId, amount, max, orderNumber }: { refundId: string; amount: number; max: number; orderNumber: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(Math.min(amount, max)));
  const [note, setNote] = useState("");
  const act = useAction(decideRefundAction, { onSuccess: () => setOpen(false) });
  const n = Number(value);
  const valid = Number.isFinite(n) && n > 0 && n <= max;
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button size="xs" variant="success" icon={<Check />} onClick={() => setOpen(true)}>Approve</Button>
      <ConfirmButton size="xs" variant="ghost" icon={<X />} className="text-red-600 hover:bg-red-50" title={`Decline refund for ${orderNumber}?`} description="The student sees your note." reason="required" confirmLabel="Decline" confirmVariant="danger"
        onConfirm={async (r) => (await act.run(refundId, false, r))?.ok ?? false}>
        Decline
      </ConfirmButton>
      <Modal open={open} onOpenChange={setOpen} title={`Approve refund for ${orderNumber}`} description="Simulated refund: the order and payment records update, but no real money moves." size="sm"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="success" loading={act.pending} disabled={!valid} onClick={() => act.run(refundId, true, note || null, n)}>Approve {valid ? inr(n) : ""}</Button></>}>
        <div className="space-y-4">
          <Field label="Amount (₹)" htmlFor={`ra-${refundId}`} hint={`Up to ${inr(max)} still refundable.`} error={valid ? null : `Enter ₹1–${max}.`}>
            <Input id={`ra-${refundId}`} type="number" min={1} max={max} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Note to student (optional)" htmlFor={`rn-${refundId}`}>
            <Textarea id={`rn-${refundId}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

export function IssueRefundButton({ orderId, orderNumber, max }: { orderId: string; orderNumber: string; max: number }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(max));
  const [reason, setReason] = useState("");
  const act = useAction(issueRefundAction, { onSuccess: () => setOpen(false) });
  const n = Number(value);
  const valid = Number.isFinite(n) && n > 0 && n <= max && reason.trim().length > 2;
  return (
    <>
      <Button size="sm" variant="outline" icon={<HandCoins />} onClick={() => setOpen(true)}>Issue refund</Button>
      <Modal open={open} onOpenChange={setOpen} title={`Refund ${orderNumber}`} description="Goodwill or partial refund. Simulated: no real money moves." size="sm"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} disabled={!valid} onClick={() => act.run(orderId, n, reason)}>Refund {Number.isFinite(n) && n > 0 ? inr(n) : ""}</Button></>}>
        <div className="space-y-4">
          <Field label="Amount (₹)" htmlFor={`ir-${orderId}`} hint={`Up to ${inr(max)}.`}>
            <Input id={`ir-${orderId}`} type="number" min={1} max={max} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Reason" htmlFor={`irr-${orderId}`}>
            <Textarea id={`irr-${orderId}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Item missing from the bag" />
          </Field>
        </div>
      </Modal>
    </>
  );
}

export function ResolveTicketButton({ ticketId }: { ticketId: string }) {
  const act = useAction(resolveTicketAction);
  return <Button size="xs" variant="soft" loading={act.pending} onClick={() => act.run(ticketId)}>Mark resolved</Button>;
}
