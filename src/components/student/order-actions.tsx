"use client";

import { useState } from "react";
import { Star, LifeBuoy, RotateCcw, XCircle } from "lucide-react";
import { cancelOrderAction, rateOrderAction, requestRefundAction, supportAction } from "@/app/actions/student";
import { useAction } from "@/components/ui/use-action";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { toast } from "sonner";
import { cn } from "@/lib/cn";

const CANCEL_REASONS = ["Ordered by mistake", "Picked the wrong slot", "Want to change items", "Class timing changed", "Other"] as const;

export function CancelOrder({ orderId, windowMin, stuck = false }: { orderId: string; windowMin: number; stuck?: boolean }) {
  return (
    <ConfirmButton
      variant={stuck ? "danger" : "outline"}
      icon={<XCircle className="size-4" />}
      title="Cancel this order?"
      description={
        stuck
          ? "The outlet hasn't accepted and your slot time has arrived, so you can cancel now. Simulated payments are refunded instantly."
          : `You can cancel within ${windowMin} minutes of ordering, until the outlet accepts. Simulated payments are refunded instantly and your slot is released.`
      }
      confirmLabel="Cancel order"
      confirmVariant="danger"
      reason="required"
      reasonOptions={CANCEL_REASONS}
      onConfirm={async (reason) => {
        const r = await cancelOrderAction(orderId, reason);
        if (r.ok) toast.success("Order cancelled");
        else {
          toast.error(r.error);
          return false;
        }
      }}
    >
      Cancel order
    </ConfirmButton>
  );
}

export function RateOrder({ orderId, outletName }: { orderId: string; outletName: string }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [review, setReview] = useState("");
  const { run, pending } = useAction(rateOrderAction, { success: "Thanks for rating!" });
  return (
    <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
      <h3 className="font-display text-base font-semibold">How was {outletName}?</h3>
      <div className="mt-3 flex gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
            className="rounded-md p-0.5 transition hover:scale-110"
          >
            <Star className={cn("size-8", (hover || rating) >= n ? "fill-amber-400 text-amber-400" : "text-ink-200")} />
          </button>
        ))}
      </div>
      {rating ? (
        <>
          <Textarea className="mt-3" rows={2} value={review} onChange={(e) => setReview(e.target.value)} maxLength={300} placeholder="Anything the outlet should know? (optional)" aria-label="Review" />
          <Button className="mt-3" loading={pending} onClick={() => run(orderId, rating, review.trim() || null)}>
            Submit rating
          </Button>
        </>
      ) : null}
    </div>
  );
}

export function RefundRequest({ orderId }: { orderId: string }) {
  return (
    <ConfirmButton
      variant="ghost"
      icon={<RotateCcw className="size-4" />}
      title="Request a refund"
      description="An admin reviews every request. Refunds in this prototype are simulated — no real money moves."
      confirmLabel="Send request"
      reason="required"
      reasonOptions={["Item missing", "Wrong item", "Quality issue", "Order not received", "Other"]}
      onConfirm={async (reason) => {
        const r = await requestRefundAction(orderId, reason);
        if (r.ok) toast.success("Refund request sent to the campus team");
        else {
          toast.error(r.error);
          return false;
        }
      }}
    >
      Request refund
    </ConfirmButton>
  );
}

export function SupportButton({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState(`Help with ${orderNumber}`);
  const [message, setMessage] = useState("");
  const { run, pending } = useAction(supportAction, { onSuccess: () => { setOpen(false); setMessage(""); } });
  return (
    <>
      <Button variant="ghost" icon={<LifeBuoy className="size-4" />} onClick={() => setOpen(true)}>
        Get help
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Contact campus support"
        description="Your message goes to the Grabbit campus admin team (in this demo, the admin dashboard)."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            <Button loading={pending} disabled={!subject.trim() || !message.trim()} onClick={() => run({ orderId, subject, message })}>
              Send
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Subject">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} />
          </Field>
          <Field label="What happened?">
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1000} />
          </Field>
        </div>
      </Modal>
    </>
  );
}
