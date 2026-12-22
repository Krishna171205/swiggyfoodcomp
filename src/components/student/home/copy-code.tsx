"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";

/** Promo code chip that copies itself; falls back to showing the code if the clipboard is blocked. */
export function CopyCode({ code, className }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy code ${code}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          toast.success(`Copied ${code}`, { description: "Paste it in the offer box at checkout.", duration: 1800 });
          setTimeout(() => setCopied(false), 1800);
        } catch {
          toast(`Code: ${code}`, { description: "Enter it in the offer box at checkout." });
        }
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1 font-mono text-xs font-semibold tracking-[0.14em] transition",
        copied ? "border-leaf-500 bg-leaf-50 text-leaf-700" : "border-brand-300 bg-brand-50 text-brand-700 hover:bg-brand-100",
        className,
      )}
    >
      {code}
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
    </button>
  );
}
