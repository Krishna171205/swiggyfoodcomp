"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Check, Vote } from "lucide-react";
import { votePollAction } from "@/app/actions/student";
import { cn } from "@/lib/cn";
import { fmtDate } from "@/lib/time";

type Poll = { id: string; question: string; ends_at: Date | null; total: number; myVote: string | null; options: { id: string; label: string; votes: number }[] };

export function PollCard({ poll, signedIn }: { poll: Poll; signedIn: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const showResults = Boolean(poll.myVote) || !signedIn;
  return (
    <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-600"><Vote className="size-3.5" /> Campus poll</p>
      <h3 className="mt-1 font-display text-lg font-semibold">{poll.question}</h3>
      <ul className="mt-4 space-y-2">
        {poll.options.map((o) => {
          const share = poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
          const mine = poll.myVote === o.id;
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={pending || !signedIn}
                onClick={() =>
                  start(async () => {
                    const r = await votePollAction(poll.id, o.id);
                    if (r.ok) {
                      toast.success(poll.myVote ? "Vote changed" : "Vote counted");
                      router.refresh();
                    } else toast.error(r.error);
                  })
                }
                className={cn(
                  "relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left text-sm transition",
                  mine ? "border-brand-500" : "border-sand-dark hover:border-brand-300",
                  !signedIn && "cursor-default",
                )}
              >
                {showResults ? (
                  <motion.span
                    className={cn("absolute inset-y-0 left-0", mine ? "bg-brand-100" : "bg-sand/80")}
                    initial={{ width: 0 }}
                    animate={{ width: `${share}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                  />
                ) : null}
                <span className="relative flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 font-medium text-ink-900">
                    {mine ? <Check className="size-4 text-brand-600" /> : null}
                    {o.label}
                  </span>
                  {showResults ? <span className="tabular text-xs font-semibold text-ink-600">{share}%</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-400">
        {poll.total} vote{poll.total === 1 ? "" : "s"}
        {poll.ends_at ? ` · closes ${fmtDate(poll.ends_at)}` : ""}
        {signedIn ? (poll.myVote ? " · tap another option to change your vote" : "") : " · sign in to vote"}
      </p>
    </div>
  );
}
