"use server";

import { cookies } from "next/headers";
import { actorFor } from "@/server/auth/session";
import { run } from "@/server/action";
import { transaction } from "@/server/services/tx";
import { getDb } from "@/server/db";
import { badRequest, forbidden } from "@/server/errors";
import { merchantContext, setAccepting, setItemFlag, startBatch, updateOutletSettings, upsertCategory, deleteCategory, upsertItem, type ItemInput, type OutletSettingsInput } from "@/server/services/merchant";
import { merchantTransition, validatePickupCode } from "@/server/services/orders";
import { setSlotOverride } from "@/server/services/slots";
import { saveImage } from "@/server/storage";
import { OUTLET_COOKIE } from "@/server/merchant-context";

const staff = () => actorFor(["merchant", "admin"]);

export async function selectOutletAction(outletId: string) {
  return run(async () => {
    const a = await staff();
    const ctx = await merchantContext(await getDb(), a);
    if (!ctx.outlets.some((o) => o.id === outletId)) throw forbidden("You don't manage that outlet.");
    (await cookies()).set(OUTLET_COOKIE, outletId, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 180 });
  });
}

export async function orderTransitionAction(orderId: string, to: "accepted" | "preparing" | "ready" | "cancelled", reason?: string | null) {
  return run(async () => {
    const a = await staff();
    if (to === "cancelled" && !reason?.trim()) throw badRequest("Give the student a reason for rejecting.");
    return transaction((q, after) => merchantTransition(q, after, a, orderId, to, reason?.trim() || null));
  });
}

export async function verifyPickupAction(code: string, outletId: string | null) {
  return run(async () => {
    const a = await staff();
    return transaction((q, after) => validatePickupCode(q, after, a, code, outletId));
  });
}

export async function startBatchAction(outletId: string, orderIds: string[]) {
  return run(async () => {
    const a = await staff();
    return transaction((q, after) => startBatch(q, after, a, outletId, orderIds));
  }, { message: "Batch started — each order still has its own ticket." });
}

// ---------------- menu ----------------
export async function saveCategoryAction(outletId: string, input: { id?: string; name: string; isActive?: boolean }) {
  return run(async () => {
    const a = await staff();
    return transaction((q) => upsertCategory(q, a, outletId, input));
  }, { message: "Category saved" });
}

export async function deleteCategoryAction(outletId: string, categoryId: string) {
  return run(async () => {
    const a = await staff();
    await transaction((q) => deleteCategory(q, a, outletId, categoryId));
  }, { message: "Category deleted" });
}

export async function saveItemAction(outletId: string, input: ItemInput) {
  return run(async () => {
    const a = await staff();
    return transaction((q, after) => upsertItem(q, after, a, outletId, input));
  });
}

export async function itemFlagAction(itemId: string, flag: "available" | "unavailable" | "sold_out_today" | "back_in_stock" | "archive" | "restore") {
  return run(async () => {
    const a = await staff();
    return transaction((q, after) => setItemFlag(q, after, a, itemId, flag));
  });
}

export async function uploadImageAction(fd: FormData) {
  return run(async () => {
    await staff();
    const file = fd.get("file");
    if (!(file instanceof File)) throw badRequest("Choose an image to upload.");
    return saveImage(file);
  }, { refresh: false });
}

// ---------------- outlet ----------------
export async function saveOutletSettingsAction(outletId: string, input: OutletSettingsInput) {
  return run(async () => {
    const a = await staff();
    await transaction((q, after) => updateOutletSettings(q, after, a, outletId, input));
  }, { message: "Outlet settings saved" });
}

export async function setAcceptingAction(outletId: string, input: { accepting: boolean; closeForMinutes?: number | null; note?: string | null }) {
  return run(async () => {
    const a = await staff();
    await transaction((q, after) => setAccepting(q, after, a, outletId, input));
  });
}

export async function slotOverrideAction(outletId: string, slotStartIso: string, change: { blocked?: boolean; capacity?: number }) {
  return run(async () => {
    const a = await staff();
    const d = new Date(slotStartIso);
    if (Number.isNaN(d.getTime())) throw badRequest("Invalid slot.");
    await transaction((q, after) => setSlotOverride(q, after, a, outletId, d, change));
  }, { message: "Slot updated" });
}
