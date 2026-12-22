"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { saveCampusAction, saveLocationAction, saveZoneAction } from "@/app/actions/admin";
import { campusSchema, locationSchema, zoneSchema, LOCATION_KINDS } from "@/lib/schemas";
import { LOCATION_KIND_LABEL } from "@/lib/constants";
import { ToggleRow } from "./toggle-row";

function Trigger({ edit, label, onClick }: { edit: boolean; label: string; onClick: () => void }) {
  return edit ? (
    <Button size="xs" variant="ghost" icon={<Pencil />} onClick={onClick} aria-label={`Edit ${label}`}>Edit</Button>
  ) : (
    <Button size="sm" variant="outline" icon={<Plus />} onClick={onClick}>{label}</Button>
  );
}

// ---------------------------------------------------------------- campus
export interface CampusValues { id?: string; code: string; name: string; shortName: string; city: string; address: string | null; isActive: boolean; opensAt: string; closesAt: string; deliveryEnabled: boolean; serviceFee: number; maxActiveOrders: number }

export function CampusFormButton({ initial }: { initial?: CampusValues }) {
  const [open, setOpen] = useState(false);
  const blank: CampusValues = { code: "", name: "", shortName: "", city: "New Delhi", address: "", isActive: true, opensAt: "08:00", closesAt: "23:00", deliveryEnabled: true, serviceFee: 5, maxActiveOrders: 3 };
  const form = useForm({ resolver: zodResolver(campusSchema), defaultValues: initial ?? blank });
  const { register, handleSubmit, control, reset, formState: { errors } } = form;
  const act = useAction(saveCampusAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Trigger edit={Boolean(initial)} label={initial ? initial.name : "Add campus"} onClick={() => { reset(initial ?? blank); setOpen(true); }} />
      <Modal open={open} onOpenChange={setOpen} title={initial ? `Edit ${initial.shortName}` : "Add a campus"} size="lg"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} onClick={handleSubmit((v) => act.run(v))}>Save campus</Button></>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit((v) => act.run(v))}>
          <Field label="Name" htmlFor="c-name" error={errors.name?.message} className="sm:col-span-2"><Input id="c-name" {...register("name")} /></Field>
          <Field label="Short name" htmlFor="c-short" error={errors.shortName?.message}><Input id="c-short" {...register("shortName")} /></Field>
          <Field label="Code" htmlFor="c-code" error={errors.code?.message} hint="Unique, e.g. DTU"><Input id="c-code" {...register("code")} className="uppercase" /></Field>
          <Field label="City" htmlFor="c-city" error={errors.city?.message}><Input id="c-city" {...register("city")} /></Field>
          <Field label="Address" htmlFor="c-addr" error={errors.address?.message}><Input id="c-addr" {...register("address")} /></Field>
          <Field label="Service opens" htmlFor="c-open" error={errors.opensAt?.message}><Input id="c-open" type="time" {...register("opensAt")} /></Field>
          <Field label="Service closes" htmlFor="c-close" error={errors.closesAt?.message}><Input id="c-close" type="time" {...register("closesAt")} /></Field>
          <Field label="Service fee per order (₹)" htmlFor="c-fee" error={errors.serviceFee?.message}><Input id="c-fee" type="number" step="0.5" {...register("serviceFee")} /></Field>
          <Field label="Active orders per student" htmlFor="c-max" error={errors.maxActiveOrders?.message}><Input id="c-max" type="number" {...register("maxActiveOrders")} /></Field>
          <div className="divide-y divide-sand rounded-2xl border border-sand px-4 sm:col-span-2">
            <Controller control={control} name="isActive" render={({ field }) => <ToggleRow label="Campus live" help="Students can pick this campus." checked={Boolean(field.value)} onChange={field.onChange} />} />
            <Controller control={control} name="deliveryEnabled" render={({ field }) => <ToggleRow label="Campus delivery" help="Turn off to run pickup-only." checked={Boolean(field.value)} onChange={field.onChange} />} />
          </div>
        </form>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- zone
export interface ZoneValues { id?: string; campusId: string; name: string; description: string | null; deliveryFee: number; etaMinutes: number; maxDistanceM: number; isActive: boolean }

export function ZoneFormButton({ campusId, initial }: { campusId: string; initial?: ZoneValues }) {
  const [open, setOpen] = useState(false);
  const blank: ZoneValues = { campusId, name: "", description: "", deliveryFee: 20, etaMinutes: 15, maxDistanceM: 1500, isActive: true };
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({ resolver: zodResolver(zoneSchema), defaultValues: initial ?? blank });
  const act = useAction(saveZoneAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Trigger edit={Boolean(initial)} label={initial ? initial.name : "Add zone"} onClick={() => { reset(initial ?? blank); setOpen(true); }} />
      <Modal open={open} onOpenChange={setOpen} title={initial ? `Edit ${initial.name}` : "Add a delivery zone"} description="Delivery fee and ETA apply to every drop point in the zone."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} onClick={handleSubmit((v) => act.run(v))}>Save zone</Button></>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit((v) => act.run(v))}>
          <Field label="Name" htmlFor="z-name" error={errors.name?.message} className="sm:col-span-2"><Input id="z-name" {...register("name")} /></Field>
          <Field label="Description" htmlFor="z-desc" error={errors.description?.message} className="sm:col-span-2"><Textarea id="z-desc" rows={2} {...register("description")} /></Field>
          <Field label="Delivery fee (₹)" htmlFor="z-fee" error={errors.deliveryFee?.message}><Input id="z-fee" type="number" {...register("deliveryFee")} /></Field>
          <Field label="ETA (minutes)" htmlFor="z-eta" error={errors.etaMinutes?.message}><Input id="z-eta" type="number" {...register("etaMinutes")} /></Field>
          <Field label="Max distance (m)" htmlFor="z-dist" error={errors.maxDistanceM?.message}><Input id="z-dist" type="number" step="50" {...register("maxDistanceM")} /></Field>
          <div className="flex items-end"><Controller control={control} name="isActive" render={({ field }) => <ToggleRow label="Active" checked={Boolean(field.value)} onChange={field.onChange} />} /></div>
        </form>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- location
export interface LocationValues { id?: string; campusId: string; zoneId: string | null; name: string; kind: (typeof LOCATION_KINDS)[number]; description: string | null; mapX: number; mapY: number; isPickupPoint: boolean; isDeliveryPoint: boolean; isActive: boolean }

export function LocationFormButton({ campusId, zones, initial }: { campusId: string; zones: { id: string; name: string }[]; initial?: LocationValues }) {
  const [open, setOpen] = useState(false);
  const blank: LocationValues = { campusId, zoneId: zones[0]?.id ?? null, name: "", kind: "pickup_point", description: "", mapX: 50, mapY: 50, isPickupPoint: true, isDeliveryPoint: false, isActive: true };
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({ resolver: zodResolver(locationSchema), defaultValues: initial ?? blank });
  const act = useAction(saveLocationAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Trigger edit={Boolean(initial)} label={initial ? initial.name : "Add location"} onClick={() => { reset(initial ?? blank); setOpen(true); }} />
      <Modal open={open} onOpenChange={setOpen} title={initial ? `Edit ${initial.name}` : "Add a campus location"} description="Pickup points host outlet counters; delivery points are where partners hand over orders." size="lg"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} onClick={handleSubmit((v) => act.run(v))}>Save location</Button></>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit((v) => act.run(v))}>
          <Field label="Name" htmlFor="l-name" error={errors.name?.message} className="sm:col-span-2"><Input id="l-name" {...register("name")} /></Field>
          <Field label="Type" htmlFor="l-kind" error={errors.kind?.message}>
            <Select id="l-kind" {...register("kind")}>{LOCATION_KINDS.map((k) => <option key={k} value={k}>{LOCATION_KIND_LABEL[k]}</option>)}</Select>
          </Field>
          <Field label="Delivery zone" htmlFor="l-zone" error={errors.zoneId?.message}>
            <Select id="l-zone" {...register("zoneId")}><option value="">No zone</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</Select>
          </Field>
          <Field label="Description" htmlFor="l-desc" error={errors.description?.message} className="sm:col-span-2"><Input id="l-desc" {...register("description")} /></Field>
          <Field label="Map X (0–100)" htmlFor="l-x" error={errors.mapX?.message} hint="Position on the schematic campus map."><Input id="l-x" type="number" {...register("mapX")} /></Field>
          <Field label="Map Y (0–100)" htmlFor="l-y" error={errors.mapY?.message}><Input id="l-y" type="number" {...register("mapY")} /></Field>
          <div className="divide-y divide-sand rounded-2xl border border-sand px-4 sm:col-span-2">
            <Controller control={control} name="isPickupPoint" render={({ field }) => <ToggleRow label="Pickup point" help="Outlets can have their counter here." checked={Boolean(field.value)} onChange={field.onChange} />} />
            <Controller control={control} name="isDeliveryPoint" render={({ field }) => <ToggleRow label="Delivery drop point" help="Students can choose it at checkout." checked={Boolean(field.value)} onChange={field.onChange} />} />
            <Controller control={control} name="isActive" render={({ field }) => <ToggleRow label="Active" checked={Boolean(field.value)} onChange={field.onChange} />} />
          </div>
        </form>
      </Modal>
    </>
  );
}
