"use client";

import * as RD from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, type ButtonVariant, type ButtonSize } from "./button";
import { Textarea, Select } from "./field";

export function Modal({
  open, onOpenChange, title, description, children, footer, size = "md", sheet,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  /** Bottom sheet on small screens (student app). */
  sheet?: boolean;
}) {
  const width = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-xl", xl: "sm:max-w-3xl" }[size];
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] data-[state=open]:animate-[rise_0.2s_ease-out]" />
        <RD.Content
          className={cn(
            "fixed z-50 flex max-h-[92dvh] w-full flex-col bg-white shadow-lift focus:outline-none",
            sheet
              ? "inset-x-0 bottom-0 rounded-t-3xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
              : "left-1/2 top-1/2 max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl",
            width,
            "data-[state=open]:animate-rise",
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-6">
            <div className="min-w-0">
              <RD.Title className="font-display text-lg font-semibold text-ink-900">{title}</RD.Title>
              {description ? <RD.Description className="mt-1 text-sm text-ink-500">{description}</RD.Description> : <RD.Description className="sr-only">Dialog</RD.Description>}
            </div>
            <RD.Close className="-mr-1 grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100 hover:text-ink-900" aria-label="Close">
              <X className="size-5" />
            </RD.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-sand px-5 py-4 pb-safe sm:px-6">{footer}</div> : null}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

/**
 * A button that asks for confirmation (and optionally a reason) before
 * running a consequential action.
 */
export function ConfirmButton({
  children, title, description, confirmLabel = "Confirm", variant = "outline", size = "sm", confirmVariant = "primary",
  reason, reasonOptions, onConfirm, disabled, icon, className,
}: {
  children: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  confirmVariant?: ButtonVariant;
  /** Ask for a reason: "required" | "optional". */
  reason?: "required" | "optional";
  reasonOptions?: readonly string[];
  /** Return false to keep the dialog open. */
  onConfirm: (reason: string) => Promise<unknown> | unknown;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const value = choice && choice !== "Other" ? choice : text.trim();
  const blocked = reason === "required" && !value;
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)} disabled={disabled} icon={icon} className={className}>
        {children}
      </Button>
      <Modal
        open={open}
        onOpenChange={(o) => {
          if (!busy) setOpen(o);
        }}
        title={title}
        description={description}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Go back
            </Button>
            <Button
              variant={confirmVariant}
              loading={busy}
              disabled={blocked}
              onClick={async () => {
                setBusy(true);
                try {
                  // Returning false keeps the dialog open (e.g. the server refused).
                  if ((await onConfirm(value)) === false) return;
                  setOpen(false);
                  setChoice("");
                  setText("");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </Button>
          </>
        }
      >
        {reason ? (
          <div className="space-y-3 pt-1">
            {reasonOptions?.length ? (
              <Select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Reason">
                <option value="">Choose a reason…</option>
                {reasonOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            ) : null}
            {!reasonOptions?.length || choice === "Other" ? (
              <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={reason === "required" ? "Reason (required)" : "Add a note (optional)"} maxLength={300} aria-label="Reason" />
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
