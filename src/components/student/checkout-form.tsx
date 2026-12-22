"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { Bike, CalendarClock, Check, CreditCard, Info, Loader2, MapPin, ShieldCheck, Smartphone, Store, Tag, Wallet, Crown, Coins, AlertTriangle } from "lucide-react";
import type { DeliveryOption, Quote } from "@/server/services/checkout";
import type { SlotBoard } from "@/server/services/slots";
import type { SlotView } from "@/lib/slots";
import type { Fulfilment, PaymentMethod } from "@/lib/constants";
import { placeOrderAction, quoteAction } from "@/app/actions/student";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { inr } from "@/lib/money";
import { addMinutes, fmtTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { SlotPicker, slotKey } from "./slot-picker";

export interface CheckoutProps {
  outlet: { name: string; slug: string; acceptsCash: boolean; supportsPickup: boolean };
  lines: { id: string; name: string; quantity: number; lineTotal: number; detail: string | null }[];
  board: SlotBoard;
  pickupLocation: { name: string; description: string | null } | null;
  deliveryEnabled: boolean;
  deliveryOptions: DeliveryOption[];
  coinsBalance: number;
  maxRedeemPct: number;
  mealPass: { active: boolean; pct: number; maxDiscount: number };
  offers: { code: string; title: string; description: string | null }[];
  initial: { fulfilment: Fulfilment; locationId: string | null; quote: Quote | null; quoteError: string | null };
  demoMode: boolean;
}

type QuoteInput = { fulfilment: Fulfilment; deliveryLocationId: string | null; promoCode: string | null; useCoins: boolean };

const PAYMENTS: { id: PaymentMethod; label: string; sub: string; icon: typeof Smartphone }[] = [
  { id: "demo_upi", label: "UPI", sub: "Simulated · no money moves", icon: Smartphone },
  { id: "demo_card", label: "Card", sub: "Simulated · no card details asked", icon: CreditCard },
  { id: "cash", label: "Pay at counter", sub: "Cash or UPI when you collect", icon: Wallet },
];

export function CheckoutForm(p: CheckoutProps) {
  const router = useRouter();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [fulfilment, setFulfilment] = useState<Fulfilment>(p.initial.fulfilment);
  const [locationId, setLocationId] = useState<string | null>(p.initial.locationId);
  const [slot, setSlot] = useState<string>("asap");
  const [promoDraft, setPromoDraft] = useState("");
  const [promo, setPromo] = useState<string | null>(null);
  const [useCoins, setUseCoins] = useState(false);
  const [payment, setPayment] = useState<PaymentMethod>("demo_upi");
  const [note, setNote] = useState("");
  const [instructions, setInstructions] = useState("");
  const [failPayment, setFailPayment] = useState(false);
  const [q, setQ] = useState<Quote | null>(p.initial.quote);
  const [quoteError, setQuoteError] = useState<string | null>(p.initial.quoteError);
  const [quoting, startQuote] = useTransition();
  const [placing, setPlacing] = useState(false);
  const [alternatives, setAlternatives] = useState<SlotView[] | null>(null);
  const seq = useRef(0);
  // On phones the summary (and its Pay button) sits at the very bottom of a long
  // page, so a sticky pay bar follows the student until the real button is on screen.
  const payRef = useRef<HTMLDivElement>(null);
  const [payVisible, setPayVisible] = useState(false);
  useEffect(() => {
    const el = payRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setPayVisible(e.isIntersecting), { rootMargin: "0px 0px -40px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const requote = (next: Partial<QuoteInput>) => {
    const input: QuoteInput = { fulfilment, deliveryLocationId: locationId, promoCode: promo, useCoins, ...next };
    const n = ++seq.current;
    startQuote(async () => {
      const r = await quoteAction({ ...input, deliveryLocationId: input.fulfilment === "delivery" ? input.deliveryLocationId : null });
      if (n !== seq.current) return;
      if (r.ok) {
        setQ(r.data);
        setQuoteError(null);
        if (input.promoCode && r.data.promo) {
          if (r.data.promo.ok) toast.success(r.data.promo.message);
          else {
            toast.error(r.data.promo.message);
            setPromo(null);
          }
        }
      } else {
        setQuoteError(r.error);
      }
    });
  };

  const selectedSlot = slot === "asap" ? p.board.slots.find((s) => s.recommended) : p.board.slots.find((s) => slotKey(s) === slot);
  const slotGone = slot !== "asap" && (!selectedSlot || !(selectedSlot.status === "available" || selectedSlot.status === "filling"));
  const delivery = fulfilment === "delivery" ? p.deliveryOptions.find((o) => o.locationId === locationId) ?? null : null;
  const cashAllowed = p.outlet.acceptsCash && fulfilment === "pickup";
  const effectivePayment: PaymentMethod = payment === "cash" && !cashAllowed ? "demo_upi" : payment;
  const promoApplied = q?.promo?.ok ? q.promo : null;
  const canPlace = Boolean(q) && !quoteError && !quoting && !placing && Boolean(selectedSlot) && !slotGone && (fulfilment === "pickup" || Boolean(delivery?.eligible));

  async function place() {
    if (!canPlace) return;
    setPlacing(true);
    setAlternatives(null);
    const r = await placeOrderAction({
      idempotencyKey,
      fulfilment,
      deliveryLocationId: fulfilment === "delivery" ? locationId : null,
      deliveryNote: fulfilment === "delivery" ? note : null,
      promoCode: promo,
      useCoins,
      slotStart: slot,
      paymentMethod: effectivePayment,
      specialInstructions: instructions,
      simulatePaymentFailure: p.demoMode && failPayment,
    });
    if (r.ok) {
      toast.success(r.data.replayed ? "That order was already placed — opening it." : `Order ${r.data.orderNumber} placed`);
      router.push(`/orders/${r.data.orderId}?placed=1`);
      return;
    }
    setPlacing(false);
    const alts = (r.data as { alternatives?: SlotView[] } | undefined)?.alternatives;
    if (r.code === "conflict" && alts?.length) {
      setAlternatives(alts);
      router.refresh();
    }
    toast.error(r.error);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-5">
        {/* Fulfilment */}
        <Section title="How do you want it?" step={1}>
          <div className="grid grid-cols-2 gap-3">
            <ModeCard
              active={fulfilment === "pickup"}
              disabled={!p.outlet.supportsPickup}
              icon={<Store className="size-5" />}
              title="Smart Slot pickup"
              sub={p.outlet.supportsPickup ? "Skip the queue, collect with a QR" : "Not offered by this outlet"}
              onClick={() => {
                setFulfilment("pickup");
                requote({ fulfilment: "pickup" });
              }}
            />
            <ModeCard
              active={fulfilment === "delivery"}
              disabled={!p.deliveryEnabled}
              icon={<Bike className="size-5" />}
              title="Campus delivery"
              sub={p.deliveryEnabled ? "To your hostel or block" : "Not available for this outlet"}
              onClick={() => {
                const loc = locationId ?? p.deliveryOptions.find((o) => o.eligible)?.locationId ?? null;
                setFulfilment("delivery");
                setLocationId(loc);
                if (payment === "cash") setPayment("demo_upi");
                requote({ fulfilment: "delivery", deliveryLocationId: loc });
              }}
            />
          </div>
          {fulfilment === "pickup" && p.pickupLocation ? (
            <p className="mt-3 flex items-start gap-2 text-sm text-ink-600">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" />
              <span>
                Collect at <b>{p.outlet.name}</b>, {p.pickupLocation.name}
                {p.pickupLocation.description ? <span className="block text-xs text-ink-500">{p.pickupLocation.description}</span> : null}
              </span>
            </p>
          ) : null}
        </Section>

        {/* Delivery location */}
        {fulfilment === "delivery" ? (
          <Section title="Deliver to" step={2}>
            <div className="grid gap-2 sm:grid-cols-2">
              {p.deliveryOptions.map((o) => (
                <button
                  key={o.locationId}
                  type="button"
                  disabled={!o.eligible}
                  onClick={() => {
                    setLocationId(o.locationId);
                    requote({ deliveryLocationId: o.locationId });
                  }}
                  aria-pressed={locationId === o.locationId}
                  className={cn(
                    "rounded-xl border p-3 text-left transition",
                    locationId === o.locationId ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : o.eligible ? "border-sand-dark bg-white hover:border-brand-300" : "cursor-not-allowed border-sand bg-sand/40 opacity-70",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink-900">{o.name}</span>
                    {o.savedLabel ? <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">{o.savedLabel}</span> : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-500">
                    {o.eligible ? `${o.zoneName} · ${inr(o.fee)} · ~${o.etaMinutes} min · ${(o.distanceM / 1000).toFixed(1)} km` : o.reason}
                  </span>
                </button>
              ))}
            </div>
            {!p.deliveryOptions.some((o) => o.eligible) ? <p className="mt-3 text-sm text-nonveg">No delivery points are in range of this outlet. Choose pickup instead.</p> : null}
            <Input className="mt-3" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Room / landmark for the partner (optional)" aria-label="Delivery note" />
          </Section>
        ) : null}

        {/* Slot */}
        <Section
          title={fulfilment === "pickup" ? "Choose your pickup slot" : "When should it leave the kitchen?"}
          step={fulfilment === "pickup" ? 2 : 3}
          aside={
            <span className="inline-flex items-center gap-1 text-xs text-ink-500">
              <CalendarClock className="size-3.5" /> Live capacity
            </span>
          }
        >
          <SlotPicker slots={p.board.slots} value={slot} onChange={(v) => { setSlot(v); setAlternatives(null); }} verb={fulfilment === "pickup" ? "Pickup" : "Leaves kitchen"} />
          <AnimatePresence>
            {alternatives?.length ? (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-sm font-semibold text-amber-900">That slot just filled. Closest open times:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {alternatives.map((s) => (
                    <Button key={slotKey(s)} size="sm" variant="outline" onClick={() => { setSlot(slotKey(s)); setAlternatives(null); }}>
                      {fmtTime(s.start)} · {s.available} left
                    </Button>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
          {slotGone && !alternatives ? (
            <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-nonveg"><AlertTriangle className="size-4" /> That slot is no longer available. Please choose another.</p>
          ) : null}
          <details className="mt-4 text-xs text-ink-500">
            <summary className="cursor-pointer font-semibold text-ink-600">How Smart Slots work</summary>
            <p className="mt-1.5 leading-relaxed">
              {p.outlet.name} takes up to {p.board.maxPerSlot} orders per {p.board.intervalMin}-minute window. The earliest slot allows {p.board.prepMinutes} min for your slowest item
              plus a {p.board.bufferMin}-min buffer{p.board.workloadDelayMin ? `, and ${p.board.workloadDelayMin} min extra because the kitchen is at capacity (${p.board.preparingNow} orders cooking)` : ""}.
              Counts update as other students book.
            </p>
          </details>
          {fulfilment === "delivery" && delivery && selectedSlot ? (
            <p className="mt-3 text-sm text-ink-700">
              Estimated arrival around <b>{fmtTime(addMinutes(new Date(selectedSlot.start), delivery.etaMinutes))}</b> (simulated estimate).
            </p>
          ) : null}
        </Section>

        {/* Payment */}
        <Section title="Payment" step={fulfilment === "pickup" ? 3 : 4}>
          <div className="grid gap-2 sm:grid-cols-3">
            {PAYMENTS.map((m) => {
              const disabled = m.id === "cash" && !cashAllowed;
              const active = effectivePayment === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setPayment(m.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl border p-3 text-left transition",
                    active ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : disabled ? "cursor-not-allowed border-sand bg-sand/40 opacity-60" : "border-sand-dark bg-white hover:border-brand-300",
                  )}
                >
                  <m.icon className="mt-0.5 size-5 shrink-0 text-brand-600" />
                  <span>
                    <span className="block font-semibold text-ink-900">{m.label}</span>
                    <span className="block text-[11px] text-ink-500">
                      {disabled ? (fulfilment === "delivery" ? "Delivery needs prepaid" : "Not accepted here") : m.sub}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-ink-900/[0.04] p-3 text-xs text-ink-600">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink-500" />
            This is a concept prototype: UPI and card payments are simulated. No payment gateway is connected and no money is charged.
          </p>
          {p.demoMode && effectivePayment !== "cash" ? (
            <label className="mt-3 flex items-center justify-between gap-3 text-sm text-ink-600">
              <span>
                <b className="text-ink-800">Demo: simulate a declined payment</b>
                <span className="block text-xs text-ink-500">Shows what students see when a payment fails. No order is created.</span>
              </span>
              <Switch checked={failPayment} onChange={setFailPayment} label="Simulate a declined payment" />
            </label>
          ) : null}
        </Section>

        <Section title="Note for the kitchen" step={fulfilment === "pickup" ? 4 : 5} optional>
          <Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={300} rows={2} placeholder="Allergies, spice level, cutlery…" aria-label="Note for the kitchen" />
        </Section>
      </div>

      {/* Summary */}
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
          <h2 className="font-display text-lg font-semibold">{p.outlet.name}</h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {p.lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-3">
                <span className="min-w-0 text-ink-700">
                  {l.quantity} × {l.name}
                  {l.detail ? <span className="block truncate text-xs text-ink-400">{l.detail}</span> : null}
                </span>
                <span className="tabular text-ink-900">{inr(l.lineTotal)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-sand pt-4">
            {promoApplied ? (
              <div className="flex items-center justify-between rounded-xl border border-leaf-100 bg-leaf-50 px-3 py-2 text-sm">
                <span className="flex items-center gap-1.5 font-semibold text-leaf-700"><Check className="size-4" /> {promoApplied.code}</span>
                <button type="button" className="text-xs font-semibold text-ink-500 hover:text-ink-800" onClick={() => { setPromo(null); setPromoDraft(""); requote({ promoCode: null }); }}>
                  Remove
                </button>
              </div>
            ) : (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const code = promoDraft.trim().toUpperCase();
                  if (!code) return;
                  setPromo(code);
                  requote({ promoCode: code });
                }}
              >
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
                  <Input value={promoDraft} onChange={(e) => setPromoDraft(e.target.value)} placeholder="Promo code" className="pl-9 uppercase" aria-label="Promo code" maxLength={30} />
                </div>
                <Button type="submit" variant="dark" disabled={!promoDraft.trim() || quoting}>Apply</Button>
              </form>
            )}
            {!promoApplied && p.offers.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {p.offers.map((o) => (
                  <button
                    key={o.code}
                    type="button"
                    title={o.description ?? o.title}
                    onClick={() => { setPromoDraft(o.code); setPromo(o.code); requote({ promoCode: o.code }); }}
                    className="rounded-lg border border-dashed border-brand-300 bg-brand-50 px-2 py-1 font-mono text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                  >
                    {o.code}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {p.coinsBalance > 0 ? (
            <label className="mt-4 flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 text-ink-700">
                <Coins className="size-4 text-amber-500" />
                <span>
                  Use Grabbit coins
                  <span className="block text-xs text-ink-500">{p.coinsBalance} available · up to {p.maxRedeemPct}% of the food bill</span>
                </span>
              </span>
              <Switch checked={useCoins} onChange={(v) => { setUseCoins(v); requote({ useCoins: v }); }} label="Use Grabbit coins" />
            </label>
          ) : null}

          {p.mealPass.active ? (
            <p className="mt-3 flex items-center gap-2 rounded-xl bg-ink-900 px-3 py-2 text-xs text-white">
              <Crown className="size-4 text-amber-300" /> Meal Pass: {p.mealPass.pct}% off (up to {inr(p.mealPass.maxDiscount)}) and no platform fee
            </p>
          ) : null}

          <dl className={cn("mt-4 space-y-1.5 border-t border-sand pt-4 text-sm transition-opacity", quoting && "opacity-50")}>
            {q ? (
              <>
                <Line label="Item total" value={inr(q.totals.subtotal)} />
                {q.totals.promoDiscount > 0 ? <Line label="Promo discount" value={`−${inr(q.totals.promoDiscount)}`} good /> : null}
                {q.totals.mealPassDiscount > 0 ? <Line label="Meal Pass discount" value={`−${inr(q.totals.mealPassDiscount)}`} good /> : null}
                {q.totals.packagingFee > 0 ? <Line label="Packaging" value={inr(q.totals.packagingFee)} /> : null}
                <Line label="Platform fee" value={q.totals.serviceFee > 0 ? inr(q.totals.serviceFee) : "Free"} />
                {fulfilment === "delivery" ? <Line label="Delivery fee" value={inr(q.totals.deliveryFee)} /> : null}
                <Line label="Taxes (GST)" value={inr(q.totals.tax)} />
                {q.totals.coinsRedeemed > 0 ? <Line label="Coins" value={`−${inr(q.totals.coinsRedeemed)}`} good /> : null}
                <div className="flex items-center justify-between border-t border-dashed border-sand-dark pt-2 text-base font-bold">
                  <dt>To pay</dt>
                  <dd className="tabular">{inr(q.totals.total)}</dd>
                </div>
                {q.totals.savings > 0 ? <p className="text-right text-xs font-semibold text-leaf-700">You save {inr(q.totals.savings)}</p> : null}
              </>
            ) : (
              <p className="text-sm text-ink-500">{quoteError ?? "Calculating…"}</p>
            )}
          </dl>
          {quoteError && q ? <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-nonveg"><Info className="mt-0.5 size-3.5 shrink-0" /> {quoteError}</p> : null}

          <div ref={payRef}>
            <Button size="xl" className="mt-5 w-full" disabled={!canPlace} loading={placing} onClick={place}>
              {placing
                ? effectivePayment === "cash" ? "Placing order…" : "Processing simulated payment…"
                : q
                  ? effectivePayment === "cash" ? `Place order · ${inr(q.totals.total)}` : `Pay ${inr(q.totals.total)} (simulated)`
                  : "Place order"}
            </Button>
          </div>
          <p className="mt-2 text-center text-[11px] text-ink-400">
            {selectedSlot ? `${fulfilment === "pickup" ? "Pickup" : "Leaves kitchen"} ${fmtTime(selectedSlot.start)}–${fmtTime(selectedSlot.end)}` : "Choose a slot to continue"}
          </p>
        </div>
      </aside>

      {/* Sticky pay bar for phones and tablets; hides once the summary's own button scrolls into view. */}
      <div
        className={cn(
          "pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-sand-dark/70 bg-white/95 shadow-[0_-8px_24px_-12px_rgb(23_24_28/0.25)] backdrop-blur transition-transform duration-300 lg:hidden",
          payVisible || placing ? "translate-y-full" : "translate-y-0",
        )}
        aria-hidden={payVisible || placing}
      >
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-semibold leading-tight tabular">{q ? inr(q.totals.total) : "—"}</p>
            <p className="truncate text-[11px] text-ink-500">
              {selectedSlot ? `${fulfilment === "pickup" ? "Pickup" : "Leaves kitchen"} ${fmtTime(selectedSlot.start)}` : "Choose a slot"}
              {q?.totals.savings ? <span className="font-semibold text-leaf-700"> · saving {inr(q.totals.savings)}</span> : null}
            </p>
          </div>
          <Button size="lg" disabled={!canPlace} loading={placing} onClick={place} tabIndex={payVisible ? -1 : undefined}>
            {effectivePayment === "cash" ? "Place order" : "Pay (simulated)"}
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {placing ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] grid place-items-center bg-ink-900/40 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.95, y: 8 }} animate={{ scale: 1, y: 0 }} className="mx-4 w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-lift">
              <Loader2 className="mx-auto size-8 animate-spin text-brand-500" />
              <p className="mt-3 font-display text-lg font-semibold">{effectivePayment === "cash" ? "Placing your order" : "Simulating payment"}</p>
              <p className="mt-1 text-sm text-ink-500">
                {effectivePayment === "cash" ? "Reserving your slot with the kitchen…" : "Demo only — no money is moving. Reserving your slot…"}
              </p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Section({ title, step, children, aside, optional }: { title: string; step: number; children: React.ReactNode; aside?: React.ReactNode; optional?: boolean }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-display text-base font-semibold text-ink-900">
          <span className="grid size-6 place-items-center rounded-full bg-ink-900 text-xs font-bold text-white">{step}</span>
          {title}
          {optional ? <span className="text-xs font-normal text-ink-400">optional</span> : null}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function ModeCard({ active, disabled, icon, title, sub, onClick }: { active: boolean; disabled: boolean; icon: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex flex-col items-start gap-2 rounded-2xl border-2 p-3 text-left transition sm:p-4",
        active ? "border-brand-500 bg-brand-50" : disabled ? "cursor-not-allowed border-sand bg-sand/40 opacity-60" : "border-sand-dark bg-white hover:border-brand-200",
      )}
    >
      <span className={cn("grid size-9 place-items-center rounded-xl", active ? "bg-brand-500 text-white" : "bg-sand text-ink-700")}>{icon}</span>
      <span>
        <span className="block text-sm font-semibold text-ink-900 sm:text-base">{title}</span>
        <span className="block text-xs text-ink-500">{sub}</span>
      </span>
    </button>
  );
}

function Line({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-ink-600">{label}</dt>
      <dd className={cn("tabular", good ? "font-semibold text-leaf-700" : "text-ink-900")}>{value}</dd>
    </div>
  );
}
