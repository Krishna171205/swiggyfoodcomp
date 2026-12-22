"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, QrCode, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { verifyPickupAction } from "@/app/actions/merchant";
import { Modal } from "@/components/ui/dialog";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";

type Result = { orderNumber: string; kind: "collected" | "handed_to_partner"; customer: string; items: string; partnerName?: string };

interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
declare global {
  interface Window { BarcodeDetector?: new (opts: { formats: string[] }) => Detector }
}

/**
 * Counter verification. Staff type the 6-character code or scan the student's /
 * partner's QR. The server flips the token to used exactly once.
 */
export function VerifyCode({ outletId, label = "Verify pickup code", variant = "dark", size = "md", className }: { outletId: string; label?: string; variant?: ButtonVariant; size?: ButtonSize; className?: string }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setScanning(false);
  };

  const submit = async (value: string) => {
    const v = value.trim();
    if (!v) return;
    setBusy(true);
    setError(null);
    const r = await verifyPickupAction(v, outletId);
    setBusy(false);
    if (r.ok) {
      setResult(r.data);
      // The card that opened this dialog may disappear once the order moves on, so confirm with a toast too.
      toast.success(r.data.kind === "collected" ? `${r.data.orderNumber} collected by ${r.data.customer}` : `${r.data.orderNumber} handed to ${r.data.partnerName ?? "the partner"}`);
      setCode("");
      stopCamera();
    } else setError(r.error);
  };

  const startCamera = async () => {
    setCamError(null);
    if (!window.BarcodeDetector) {
      setCamError("This browser can't scan QR codes. Type the 6-character code instead.");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      stream.current = s;
      setScanning(true);
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch {
      setCamError("Camera access was blocked. Type the code instead.");
    }
  };

  // Poll frames while the camera is on.
  useEffect(() => {
    if (!scanning || !window.BarcodeDetector) return;
    const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    let stopped = false;
    const tick = async () => {
      if (stopped || !video.current || video.current.readyState < 2) return;
      try {
        const codes = await detector.detect(video.current);
        const hit = codes[0]?.rawValue;
        if (hit) {
          stopped = true;
          void submit(hit);
          return;
        }
      } catch {
        /* keep scanning */
      }
    };
    const id = window.setInterval(tick, 350);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  return (
    <>
      <Button variant={variant} size={size} className={className} icon={<ScanLine className="size-4" />} onClick={() => { setOpen(true); setResult(null); setError(null); }}>
        {label}
      </Button>
      <Modal
        open={open}
        onOpenChange={(o) => {
          if (!o) stopCamera();
          setOpen(o);
        }}
        title={result ? "Verified" : "Verify pickup"}
        description={result ? undefined : "Ask for the 6-character code on the student's (or delivery partner's) pickup pass, or scan its QR."}
        size="sm"
      >
        {result ? (
          <div className="py-2 text-center">
            <CheckCircle2 className="mx-auto size-12 text-leaf-600" />
            <p className="mt-2 font-display text-xl font-semibold">{result.orderNumber}</p>
            <p className="text-sm text-ink-600">
              {result.kind === "collected" ? `Hand it to ${result.customer}. Order completed.` : `Hand it to ${result.partnerName ?? "the delivery partner"}. Now out for delivery.`}
            </p>
            <p className="mt-2 rounded-xl bg-cream p-2 text-xs text-ink-600">{result.items}</p>
            <Button className="mt-4 w-full" onClick={() => setResult(null)}>Verify another</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(code);
              }}
            >
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. TSKSAW"
                autoFocus
                maxLength={200}
                className="font-mono text-lg tracking-widest uppercase"
                aria-label="Pickup code"
              />
              <Button type="submit" loading={busy} disabled={!code.trim()}>Verify</Button>
            </form>
            {error ? <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p> : null}
            <div className={cn("overflow-hidden rounded-2xl bg-ink-900", scanning ? "block" : "hidden")}>
              <video ref={video} className="aspect-square w-full object-cover" muted playsInline />
            </div>
            {scanning ? (
              <Button variant="outline" className="w-full" icon={<CameraOff className="size-4" />} onClick={stopCamera}>Stop camera</Button>
            ) : (
              <Button variant="outline" className="w-full" icon={<Camera className="size-4" />} onClick={startCamera}>Scan QR with camera</Button>
            )}
            {camError ? <p className="flex items-center gap-1.5 text-xs text-ink-500"><QrCode className="size-3.5" /> {camError}</p> : null}
          </div>
        )}
      </Modal>
    </>
  );
}
