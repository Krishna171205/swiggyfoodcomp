"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/components/ui/use-action";
import { savePromotionAction, togglePromotionAction } from "@/app/actions/admin";
import { promotionSchema, type PromotionForm } from "@/lib/schemas";
import { ToggleRow } from "./toggle-row";

export function PromotionFormButton({ initial, outlets, nowInput }: { initial?: PromotionForm & { id: string }; outlets: { id: string; name: string }[]; nowInput: string }) {
  const [open, setOpen] = useState(false);
  const blank: PromotionForm = {
    code: "", title: "", description: "", discountType: "percent", discountValue: 10, maxDiscount: 50, minOrderValue: 99, startsAt: nowInput, endsAt: "",
    usageLimitTotal: "", usageLimitPerUser: 1, outletId: "", campusId: "", isActive: true,
  };
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({ resolver: zodResolver(promotionSchema), defaultValues: initial ?? blank });
  const type = useWatch({ control, name: "discountType" });
  const act = useAction(savePromotionAction, { onSuccess: () => setOpen(false) });
  const submit = handleSubmit((v) => act.run({ ...v, id: initial?.id }));

  return (
    <>
      {initial ? (
        <Button size="xs" variant="ghost" icon={<Pencil />} onClick={() => { reset(initial); setOpen(true); }}>Edit</Button>
      ) : (
        <Button icon={<Plus />} onClick={() => { reset(blank); setOpen(true); }}>New promotion</Button>
      )}
      <Modal open={open} onOpenChange={setOpen} title={initial ? `Edit ${initial.code}` : "New promotion"} description="Codes are validated at checkout on the server: dates, limits, minimum order and scope." size="lg"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={act.pending} onClick={submit}>Save promotion</Button></>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <Field label="Code" htmlFor="p-code" error={errors.code?.message} hint="Students type this at checkout."><Input id="p-code" {...register("code")} className="uppercase" maxLength={24} /></Field>
          <Field label="Title" htmlFor="p-title" error={errors.title?.message}><Input id="p-title" {...register("title")} maxLength={80} /></Field>
          <Field label="Description" htmlFor="p-desc" error={errors.description?.message} className="sm:col-span-2"><Textarea id="p-desc" rows={2} {...register("description")} maxLength={240} /></Field>
          <Field label="Discount type" htmlFor="p-type">
            <Select id="p-type" {...register("discountType")}><option value="percent">Percent off food</option><option value="flat">Flat ₹ off</option></Select>
          </Field>
          <Field label={type === "percent" ? "Discount (%)" : "Discount (₹)"} htmlFor="p-val" error={errors.discountValue?.message}><Input id="p-val" type="number" step="1" {...register("discountValue")} /></Field>
          {type === "percent" ? (
            <Field label="Max discount (₹)" htmlFor="p-max" error={errors.maxDiscount?.message} hint="Leave blank for no cap."><Input id="p-max" type="number" {...register("maxDiscount")} /></Field>
          ) : null}
          <Field label="Minimum food total (₹)" htmlFor="p-min" error={errors.minOrderValue?.message}><Input id="p-min" type="number" {...register("minOrderValue")} /></Field>
          <Field label="Starts (IST)" htmlFor="p-start" error={errors.startsAt?.message}><Input id="p-start" type="datetime-local" {...register("startsAt")} /></Field>
          <Field label="Ends (IST)" htmlFor="p-end" error={errors.endsAt?.message} hint="Leave blank to run until paused."><Input id="p-end" type="datetime-local" {...register("endsAt")} /></Field>
          <Field label="Total uses" htmlFor="p-tot" error={errors.usageLimitTotal?.message} hint="Blank = unlimited."><Input id="p-tot" type="number" {...register("usageLimitTotal")} /></Field>
          <Field label="Uses per student" htmlFor="p-per" error={errors.usageLimitPerUser?.message}><Input id="p-per" type="number" {...register("usageLimitPerUser")} /></Field>
          <Field label="Outlet" htmlFor="p-outlet" error={errors.outletId?.message} className="sm:col-span-2">
            <Select id="p-outlet" {...register("outletId")}><option value="">All outlets on campus</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
          </Field>
          <div className="rounded-2xl border border-sand px-4 sm:col-span-2">
            <Controller control={control} name="isActive" render={({ field }) => <ToggleRow label="Active" help="Paused codes are refused at checkout." checked={Boolean(field.value)} onChange={field.onChange} />} />
          </div>
        </form>
      </Modal>
    </>
  );
}

export function PromotionToggle({ id, code, active }: { id: string; code: string; active: boolean }) {
  const act = useAction(togglePromotionAction);
  return <Switch checked={active} disabled={act.pending} label={`${code} active`} onChange={(v) => act.run(id, v)} />;
}
