"use client";

import { useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { createOutletAction, updateOutletPolicyAction } from "@/app/actions/admin";
import { ToggleRow } from "./toggle-row";

export interface OutletPolicy {
  status: "active" | "suspended" | "pending";
  isFeatured: boolean;
  isAcceptingOrders: boolean;
  locationId: string | null;
  maxOrdersPerSlot: number;
  maxConcurrentPreparing: number;
  slotIntervalMinutes: number;
  supportsPickup: boolean;
  supportsDelivery: boolean;
  acceptsCash: boolean;
  batchKitchenEnabled: boolean;
}

type Loc = { id: string; name: string };

export function OutletPolicyButton({ id, name, policy, merchantApproved, locations }: { id: string; name: string; policy: OutletPolicy; merchantApproved: boolean; locations: Loc[] }) {
  const [open, setOpen] = useState(false);
  const [p, setP] = useState(policy);
  const act = useAction(updateOutletPolicyAction, { onSuccess: () => setOpen(false) });
  const set = <K extends keyof OutletPolicy>(k: K, v: OutletPolicy[K]) => setP((x) => ({ ...x, [k]: v }));

  function save() {
    const changed: Record<string, unknown> = {};
    for (const k of Object.keys(p) as (keyof OutletPolicy)[]) {
      if (p[k] !== policy[k]) changed[k] = p[k];
    }
    // "pending" is not a status an admin can set; approving the merchant activates it.
    if (changed.status === "pending") delete changed.status;
    act.run(id, changed);
  }

  return (
    <>
      <Button size="xs" variant="outline" icon={<SlidersHorizontal />} onClick={() => { setP(policy); setOpen(true); }}>Manage</Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={name}
        description="Platform-level controls. Merchants manage menu, hours and day-to-day settings themselves."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={act.pending} onClick={save}>Save changes</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Visibility" htmlFor={`st-${id}`} hint={!merchantApproved ? "Approve the merchant first to activate." : undefined}>
            <Select id={`st-${id}`} value={p.status} onChange={(e) => set("status", e.target.value as OutletPolicy["status"])}>
              {policy.status === "pending" ? <option value="pending" disabled>Pending approval</option> : null}
              <option value="active" disabled={!merchantApproved}>Active — visible to students</option>
              <option value="suspended">Suspended — hidden</option>
            </Select>
          </Field>
          <Field label="Pickup counter location" htmlFor={`loc-${id}`}>
            <Select id={`loc-${id}`} value={p.locationId ?? ""} onChange={(e) => set("locationId", e.target.value || null)}>
              <option value="">Not set</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
          </Field>
          <Field label="Max orders per slot" htmlFor={`mo-${id}`}>
            <Input id={`mo-${id}`} type="number" min={1} max={200} value={p.maxOrdersPerSlot} onChange={(e) => set("maxOrdersPerSlot", Number(e.target.value))} />
          </Field>
          <Field label="Kitchen capacity (orders cooking at once)" htmlFor={`mc-${id}`}>
            <Input id={`mc-${id}`} type="number" min={1} max={100} value={p.maxConcurrentPreparing} onChange={(e) => set("maxConcurrentPreparing", Number(e.target.value))} />
          </Field>
          <Field label="Slot interval" htmlFor={`si-${id}`}>
            <Select id={`si-${id}`} value={p.slotIntervalMinutes} onChange={(e) => set("slotIntervalMinutes", Number(e.target.value))}>
              {[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} minutes</option>)}
            </Select>
          </Field>
        </div>
        <div className="mt-4 divide-y divide-sand rounded-2xl border border-sand px-4">
          <ToggleRow label="Featured on home" help="Shown in the featured row for students." checked={p.isFeatured} onChange={(v) => set("isFeatured", v)} />
          <ToggleRow label="Accepting orders" help="Override the outlet's open/paused switch." checked={p.isAcceptingOrders} onChange={(v) => set("isAcceptingOrders", v)} />
          <ToggleRow label="Pickup" checked={p.supportsPickup} onChange={(v) => set("supportsPickup", v)} />
          <ToggleRow label="Campus delivery" checked={p.supportsDelivery} onChange={(v) => set("supportsDelivery", v)} />
          <ToggleRow label="Cash at counter" help="Only offered for pickup orders." checked={p.acceptsCash} onChange={(v) => set("acceptsCash", v)} />
          <ToggleRow label="Batch Kitchen suggestions" checked={p.batchKitchenEnabled} onChange={(v) => set("batchKitchenEnabled", v)} />
        </div>
      </Modal>
    </>
  );
}

export function NewOutletButton({ merchants, locations }: { merchants: { id: string; name: string; status: string }[]; locations: Loc[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [merchantId, setMerchantId] = useState(merchants[0]?.id ?? "");
  const [name, setName] = useState("");
  const [locationId, setLocationId] = useState("");
  const [cuisines, setCuisines] = useState("");
  const act = useAction(createOutletAction, {
    onSuccess: () => {
      setOpen(false);
      setName("");
      setCuisines("");
      router.refresh();
    },
  });
  return (
    <>
      <Button icon={<Plus />} onClick={() => setOpen(true)} disabled={!merchants.length}>New outlet</Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Add an outlet"
        description="For a merchant opening another counter. It starts with default hours (9 AM–10 PM) and an empty menu the merchant fills in."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              loading={act.pending}
              disabled={!merchantId || name.trim().length < 2}
              onClick={() => act.run({ merchantId, name, locationId: locationId || null, cuisines: cuisines.split(",").map((c) => c.trim()).filter(Boolean).slice(0, 8) })}
            >
              Create outlet
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Merchant" htmlFor="no-m">
            <Select id="no-m" value={merchantId} onChange={(e) => setMerchantId(e.target.value)}>
              {merchants.map((m) => <option key={m.id} value={m.id}>{m.name}{m.status !== "approved" ? ` (${m.status})` : ""}</option>)}
            </Select>
          </Field>
          <Field label="Outlet name" htmlFor="no-n">
            <Input id="no-n" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Brew & Bites Express" />
          </Field>
          <Field label="Pickup counter location" htmlFor="no-l">
            <Select id="no-l" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              <option value="">Choose later</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
          </Field>
          <Field label="Cuisines" htmlFor="no-c" hint="Comma separated, up to 8.">
            <Input id="no-c" value={cuisines} onChange={(e) => setCuisines(e.target.value)} placeholder="Coffee, Sandwiches" />
          </Field>
        </div>
      </Modal>
    </>
  );
}
