"use client";

import { useState } from "react";
import { UserPlus, Repeat2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/components/ui/use-action";
import { adminReportFailureAction, assignDeliveryAction, cancelAssignmentAction, reassignDeliveryAction, setPartnerOnlineAction } from "@/app/actions/admin";
import { FAILURE_REASONS } from "@/lib/constants";

export interface PartnerOption { id: string; name: string; online: boolean; active: boolean; busyWith: string | null }

function PartnerSelect({ id, partners, value, onChange, exclude }: { id: string; partners: PartnerOption[]; value: string; onChange: (v: string) => void; exclude?: string }) {
  const usable = partners.filter((p) => p.id !== exclude);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose a partner…</option>
      {usable.map((p) => (
        <option key={p.id} value={p.id} disabled={!p.online || !p.active}>
          {p.name} — {!p.active ? "suspended" : !p.online ? "offline" : p.busyWith ? `on ${p.busyWith}` : "free"}
        </option>
      ))}
    </Select>
  );
}

export function AssignButton({ orderId, orderNumber, partners }: { orderId: string; orderNumber: string; partners: PartnerOption[] }) {
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const act = useAction(assignDeliveryAction, { onSuccess: () => { setOpen(false); setPid(""); } });
  const online = partners.filter((p) => p.online && p.active).length;
  return (
    <>
      <Button size="xs" icon={<UserPlus />} onClick={() => setOpen(true)}>Assign</Button>
      <Modal open={open} onOpenChange={setOpen} title={`Assign ${orderNumber}`} description="The partner gets an offer to accept or decline. Only online partners can be assigned." size="sm"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} disabled={!pid} onClick={() => act.run(orderId, pid)}>Send offer</Button></>}>
        {online ? (
          <Field label="Partner" htmlFor={`as-${orderId}`}><PartnerSelect id={`as-${orderId}`} partners={partners} value={pid} onChange={setPid} /></Field>
        ) : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">No partners are online. Mark one online from the partner list, or wait for someone to start their shift.</p>}
      </Modal>
    </>
  );
}

export function LiveAssignmentActions({ assignmentId, orderNumber, partnerId, status, partners }: { assignmentId: string; orderNumber: string; partnerId: string; status: string; partners: PartnerOption[] }) {
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const [reason, setReason] = useState("");
  const re = useAction(reassignDeliveryAction, { onSuccess: () => { setOpen(false); setPid(""); setReason(""); } });
  const cancel = useAction(cancelAssignmentAction);
  const fail = useAction(adminReportFailureAction);
  if (status === "picked_up") return <p className="text-[11px] text-ink-500">Partner has the food and is about to set off.</p>;
  if (status === "en_route" || status === "at_customer") {
    return (
      <ConfirmButton size="xs" variant="ghost" className="text-red-600 hover:bg-red-50" title={`Mark ${orderNumber} as failed?`} description="Use this when the partner can't complete the drop. The order returns to the kitchen counter for re-dispatch and the student is told." reason="required" reasonOptions={FAILURE_REASONS} confirmLabel="Mark failed" confirmVariant="danger"
        onConfirm={async (r) => (await fail.run(assignmentId, r))?.ok ?? false}>
        Mark failed
      </ConfirmButton>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button size="xs" variant="outline" icon={<Repeat2 />} onClick={() => setOpen(true)}>Reassign</Button>
      <ConfirmButton size="xs" variant="ghost" className="text-red-600 hover:bg-red-50" title={`Unassign ${orderNumber}?`} description="The order goes back to the unassigned queue and the partner is notified." reason="required" confirmLabel="Unassign" confirmVariant="danger"
        onConfirm={async (r) => (await cancel.run(assignmentId, r))?.ok ?? false}>
        Unassign
      </ConfirmButton>
      <Modal open={open} onOpenChange={setOpen} title={`Reassign ${orderNumber}`} size="sm"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={re.pending} disabled={!pid || reason.trim().length < 3} onClick={() => re.run(assignmentId, pid, reason)}>Reassign</Button></>}>
        <div className="space-y-4">
          <Field label="New partner" htmlFor={`re-${assignmentId}`}><PartnerSelect id={`re-${assignmentId}`} partners={partners} value={pid} onChange={setPid} exclude={partnerId} /></Field>
          <Field label="Reason" htmlFor={`rr-${assignmentId}`}><Textarea id={`rr-${assignmentId}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Partner not responding" maxLength={300} /></Field>
        </div>
      </Modal>
    </div>
  );
}

export function PartnerOnlineSwitch({ partnerId, name, online, disabled }: { partnerId: string; name: string; online: boolean; disabled?: boolean }) {
  const act = useAction(setPartnerOnlineAction);
  return <Switch checked={online} disabled={disabled || act.pending} label={`${name} online`} onChange={(v) => act.run(partnerId, v)} />;
}
