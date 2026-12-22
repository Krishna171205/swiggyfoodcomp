"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Flag, MapPinned, Navigation, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { acceptRequestAction, advanceAction, reportFailureAction, reportIssueAction, respondToOfferAction, simulateProgressAction, verifyOtpAction } from "@/app/actions/delivery";
import { DECLINE_REASONS_PARTNER, FAILURE_REASONS } from "@/lib/constants";

export function AcceptRequestButton({ orderId, disabled }: { orderId: string; disabled?: boolean }) {
  const router = useRouter();
  const act = useAction(acceptRequestAction, { onSuccess: (id) => router.push(`/delivery/assignments/${id}`) });
  return <Button className="w-full" loading={act.pending} disabled={disabled} icon={<Check />} onClick={() => act.run(orderId)}>Accept job</Button>;
}

export function OfferButtons({ assignmentId, busy }: { assignmentId: string; busy: boolean }) {
  const router = useRouter();
  const act = useAction(respondToOfferAction);
  return (
    <div className="grid grid-cols-2 gap-2">
      <ConfirmButton size="md" variant="outline" title="Decline this job?" description="Campus ops will offer it to someone else." reason="required" reasonOptions={DECLINE_REASONS_PARTNER} confirmLabel="Decline" confirmVariant="danger"
        onConfirm={async (r) => (await act.run(assignmentId, false, r))?.ok ?? false}>
        Decline
      </ConfirmButton>
      <Button loading={act.pending} disabled={busy} icon={<Check />} onClick={async () => { const r = await act.run(assignmentId, true); if (r?.ok) router.push(`/delivery/assignments/${assignmentId}`); }}>
        Accept
      </Button>
    </div>
  );
}

/** The next step for the job, shown as one large primary action plus secondary actions. */
export function JobFlow({ assignmentId, status, otpAttemptsLeft }: { assignmentId: string; status: string; otpAttemptsLeft: number }) {
  const step = useAction(advanceAction);
  const sim = useAction(simulateProgressAction);
  const [otp, setOtp] = useState("");
  const verify = useAction(verifyOtpAction, { success: (m) => m, onSuccess: () => setOtp("") });
  const fail = useAction(reportFailureAction);

  return (
    <div className="space-y-3">
      {status === "accepted" ? (
        <Button size="lg" className="w-full" icon={<Store />} loading={step.pending} onClick={() => step.run(assignmentId, "at_merchant")}>I&apos;ve reached the outlet</Button>
      ) : null}
      {status === "at_merchant" ? (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          Show the handoff code above at the counter. The outlet scans or types it to hand the food over — this screen updates by itself when they do.
        </p>
      ) : null}
      {status === "picked_up" ? (
        <Button size="lg" className="w-full" icon={<Navigation />} loading={step.pending} onClick={() => step.run(assignmentId, "en_route")}>Start delivery</Button>
      ) : null}
      {status === "en_route" ? (
        <>
          <Button size="lg" className="w-full" icon={<MapPinned />} loading={step.pending} onClick={() => step.run(assignmentId, "at_customer")}>I&apos;ve arrived at the drop point</Button>
          <Button variant="outline" className="w-full" loading={sim.pending} onClick={() => sim.run(assignmentId)}>Advance simulated route (demo)</Button>
        </>
      ) : null}
      {status === "at_customer" ? (
        <form
          className="space-y-3 rounded-2xl border border-sand-dark/60 bg-white p-4"
          onSubmit={(e) => { e.preventDefault(); verify.run(assignmentId, otp); }}
        >
          <Field label="Customer's 4-digit delivery OTP" htmlFor="otp" hint={`Ask the student for the OTP on their order screen. ${otpAttemptsLeft} attempt${otpAttemptsLeft === 1 ? "" : "s"} left.`} error={verify.error}>
            <Input id="otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{4}" maxLength={4} className="text-center font-mono text-2xl tracking-[0.6em]" placeholder="••••" />
          </Field>
          <Button type="submit" size="lg" variant="success" className="w-full" loading={verify.pending} disabled={otp.length !== 4 || otpAttemptsLeft <= 0} icon={<Check />}>Verify &amp; complete delivery</Button>
        </form>
      ) : null}
      {status === "en_route" || status === "at_customer" ? (
        <ConfirmButton size="md" variant="ghost" className="w-full text-red-600 hover:bg-red-50" icon={<AlertTriangle />} title="Report a failed delivery?" description="Return the food to the outlet counter. The order goes back for re-dispatch and the student is notified." reason="required" reasonOptions={FAILURE_REASONS} confirmLabel="Report failure" confirmVariant="danger"
          onConfirm={async (r) => (await fail.run(assignmentId, r))?.ok ?? false}>
          Couldn&apos;t deliver
        </ConfirmButton>
      ) : null}
      {["accepted", "at_merchant", "picked_up", "en_route", "at_customer"].includes(status) ? <IssueButton assignmentId={assignmentId} /> : null}
    </div>
  );
}

function IssueButton({ assignmentId }: { assignmentId: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const act = useAction(reportIssueAction, { onSuccess: () => { setOpen(false); setText(""); } });
  return (
    <>
      <Button variant="ghost" className="w-full" icon={<Flag />} onClick={() => setOpen(true)}>Report an issue</Button>
      <Modal open={open} onOpenChange={setOpen} title="Report an issue" description="Goes to campus support and the outlet. It doesn't change the delivery status." sheet size="sm"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} disabled={text.trim().length < 3} onClick={() => act.run(assignmentId, text)}>Send</Button></>}>
        <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Outlet says the order needs 10 more minutes" maxLength={300} aria-label="Issue" />
      </Modal>
    </>
  );
}
