"use client";

import { useState } from "react";
import { UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { changeUserRoleAction, setUserStatusAction } from "@/app/actions/admin";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/constants";

export function UserActions({ userId, name, role, status, self }: { userId: string; name: string; role: Role; status: string; self: boolean }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<Role>(role);
  const roleAct = useAction(changeUserRoleAction, { onSuccess: () => setOpen(false) });
  const statusAct = useAction(setUserStatusAction);
  if (self) return <span className="text-xs text-ink-400">You</span>;
  return (
    <div className="flex justify-end gap-2">
      <Button size="xs" variant="ghost" icon={<UserCog />} onClick={() => { setNext(role); setOpen(true); }}>Role</Button>
      {status === "active" ? (
        <ConfirmButton
          size="xs"
          variant="ghost"
          className="text-red-600 hover:bg-red-50"
          title={`Deactivate ${name}?`}
          description="They'll be signed out of protected pages and can't sign in until reactivated. Their order history stays intact."
          confirmLabel="Deactivate"
          confirmVariant="danger"
          onConfirm={async () => (await statusAct.run(userId, "suspended"))?.ok ?? false}
        >
          Deactivate
        </ConfirmButton>
      ) : (
        <Button size="xs" variant="soft" loading={statusAct.pending} onClick={() => statusAct.run(userId, "active")}>Reactivate</Button>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={`Change role for ${name}`}
        description="Roles decide which console a person can open. The change is audited and the person is notified."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={roleAct.pending} disabled={next === role} onClick={() => roleAct.run(userId, next)}>Save role</Button>
          </>
        }
      >
        <Field label="Role" htmlFor={`role-${userId}`}>
          <Select id={`role-${userId}`} value={next} onChange={(e) => setNext(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </Field>
        {next === "merchant" && role !== "merchant" ? (
          <p className="mt-3 rounded-xl bg-sand/70 p-3 text-xs text-ink-600">A merchant role alone doesn&apos;t link an outlet. Approve their outlet application, or create an outlet for their business on the Outlets page.</p>
        ) : null}
        {role === "delivery_partner" && next !== role ? (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">They&apos;ll be taken offline. This is refused if they&apos;re mid-delivery.</p>
        ) : null}
      </Modal>
    </div>
  );
}
