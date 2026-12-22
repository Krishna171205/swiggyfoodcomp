"use server";

import { z } from "zod";
import { actorFor } from "@/server/auth/session";
import { run } from "@/server/action";
import { parse } from "@/server/validate";
import { badRequest, forbidden } from "@/server/errors";
import { transaction } from "@/server/services/tx";
import { getDb, isSupabaseDb } from "@/server/db";
import {
  changeUserRole, createOutlet, decideRefund, issueRefund, resolveTicket, reviewMerchant, saveSettings, setCommission, setUserStatus, togglePromotion,
  updateOutletPolicy, upsertCampus, upsertLocation, upsertPromotion, upsertZone, adminOrderTransition, type MerchantDecision,
} from "@/server/services/admin";
import { adminAssign, adminCancelAssignment, adminReassign, adminSetPartnerOnline, reportFailure } from "@/server/services/delivery";
import { audit } from "@/server/services/platform";
import { resetDemoData } from "@/server/seed";
import { supabaseAuthUserFactory } from "@/server/seed/supabase-auth";
import { campusSchema, locationSchema, newOutletSchema, outletPolicySchema, promotionSchema, roleSchema, settingsSchema, zoneSchema } from "@/lib/schemas";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/constants";
import { DEFAULT_SETTINGS, type SettingKey } from "@/lib/settings";
import { fromIstInput } from "@/lib/time";
import { publish } from "@/server/realtime/bus";

const admin = () => actorFor(["admin"]);
const uuid = z.uuid();
const reasonText = (v: unknown, what = "a reason") => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw badRequest(`Give ${what}.`);
  return s.slice(0, 300);
};

// ---------------- users ----------------
export async function setUserStatusAction(userId: string, status: "active" | "suspended") {
  return run(async () => {
    const a = await admin();
    const s = parse(z.enum(["active", "suspended"]), status);
    await transaction((q, after) => setUserStatus(q, after, a, parse(uuid, userId), s));
  }, { message: status === "suspended" ? "Account deactivated" : "Account reactivated" });
}

export async function changeUserRoleAction(userId: string, role: string) {
  return run(async () => {
    const a = await admin();
    await transaction((q, after) => changeUserRole(q, after, a, parse(uuid, userId), parse(roleSchema, role)));
  }, { message: "Role updated" });
}

// ---------------- merchants ----------------
export async function reviewMerchantAction(merchantId: string, decision: MerchantDecision, reason?: string | null) {
  return run(async () => {
    const a = await admin();
    const d = parse(z.enum(["approve", "reject", "suspend", "reactivate"]), decision);
    await transaction((q, after) => reviewMerchant(q, after, a, parse(uuid, merchantId), d, reason?.trim().slice(0, 300) || null));
  }, { message: { approve: "Merchant approved", reject: "Application rejected", suspend: "Merchant suspended", reactivate: "Merchant reactivated" }[decision] });
}

export async function setCommissionAction(merchantId: string, rate: number) {
  return run(async () => {
    const a = await admin();
    const r = parse(z.coerce.number().min(0, "Commission must be 0–50%.").max(50, "Commission must be 0–50%."), rate);
    await transaction((q) => setCommission(q, a, parse(uuid, merchantId), r));
  }, { message: "Commission updated" });
}

// ---------------- outlets ----------------
export async function updateOutletPolicyAction(outletId: string, policy: unknown) {
  return run(async () => {
    const a = await admin();
    const p = parse(outletPolicySchema, policy);
    await transaction((q, after) => updateOutletPolicy(q, after, a, parse(uuid, outletId), p));
  }, { message: "Outlet updated" });
}

export async function createOutletAction(input: unknown) {
  return run(async () => {
    const a = await admin();
    const v = parse(newOutletSchema, input);
    return transaction((q, after) => createOutlet(q, after, a, { ...v, locationId: v.locationId ?? null }));
  }, { message: "Outlet created" });
}

// ---------------- campuses ----------------
export async function saveCampusAction(input: unknown) {
  return run(async () => {
    const a = await admin();
    const v = parse(campusSchema, input);
    return transaction((q) => upsertCampus(q, a, { ...v, address: v.address ?? null }));
  }, { message: "Campus saved" });
}

export async function saveZoneAction(input: unknown) {
  return run(async () => {
    const a = await admin();
    const v = parse(zoneSchema, input);
    return transaction((q) => upsertZone(q, a, { ...v, description: v.description ?? null }));
  }, { message: "Delivery zone saved" });
}

export async function saveLocationAction(input: unknown) {
  return run(async () => {
    const a = await admin();
    const v = parse(locationSchema, input);
    return transaction((q) => upsertLocation(q, a, { ...v, zoneId: v.zoneId ?? null, description: v.description ?? null }));
  }, { message: "Location saved" });
}

// ---------------- orders, refunds, support ----------------
export async function adminOrderTransitionAction(orderId: string, to: OrderStatus, reason?: string | null) {
  return run(async () => {
    const a = await admin();
    const status = parse(z.enum(ORDER_STATUSES), to);
    const note = status === "cancelled" ? reasonText(reason, "a cancellation reason") : reason?.trim().slice(0, 300) || null;
    await transaction((q, after) => adminOrderTransition(q, after, a, parse(uuid, orderId), status, note));
  }, { message: "Order updated" });
}

export async function decideRefundAction(refundId: string, approve: boolean, note: string | null, amount?: number | null) {
  return run(async () => {
    const a = await admin();
    const amt = amount == null ? null : parse(z.coerce.number().positive("Refund must be more than ₹0."), amount);
    await transaction((q, after) => decideRefund(q, after, a, parse(uuid, refundId), Boolean(approve), note?.trim().slice(0, 300) || null, amt));
  }, { message: approve ? "Refund approved (simulated)" : "Refund request declined" });
}

export async function issueRefundAction(orderId: string, amount: number, reason: string) {
  return run(async () => {
    const a = await admin();
    const amt = parse(z.coerce.number().positive("Refund must be more than ₹0."), amount);
    await transaction((q, after) => issueRefund(q, after, a, parse(uuid, orderId), amt, reasonText(reason)));
  }, { message: "Refund issued (simulated)" });
}

export async function resolveTicketAction(ticketId: string) {
  return run(async () => {
    const a = await admin();
    await transaction((q, after) => resolveTicket(q, after, a, parse(uuid, ticketId)));
  }, { message: "Ticket resolved" });
}

// ---------------- dispatch ----------------
export async function assignDeliveryAction(orderId: string, partnerId: string) {
  return run(async () => {
    const a = await admin();
    return transaction((q, after) => adminAssign(q, after, a, parse(uuid, orderId), parse(uuid, partnerId)));
  }, { message: "Partner assigned — waiting for them to accept" });
}

export async function cancelAssignmentAction(assignmentId: string, reason: string) {
  return run(async () => {
    const a = await admin();
    await transaction((q, after) => adminCancelAssignment(q, after, a, parse(uuid, assignmentId), reasonText(reason)));
  }, { message: "Assignment cancelled — the order is back in the queue" });
}

export async function reassignDeliveryAction(assignmentId: string, partnerId: string, reason: string) {
  return run(async () => {
    const a = await admin();
    return transaction((q, after) => adminReassign(q, after, a, parse(uuid, assignmentId), parse(uuid, partnerId), reasonText(reason)));
  }, { message: "Delivery reassigned" });
}

export async function adminReportFailureAction(assignmentId: string, reason: string) {
  return run(async () => {
    const a = await admin();
    await transaction((q, after) => reportFailure(q, after, a, parse(uuid, assignmentId), reasonText(reason)));
  }, { message: "Delivery marked failed — the order is back for re-dispatch" });
}

export async function setPartnerOnlineAction(partnerId: string, online: boolean) {
  return run(async () => {
    const a = await admin();
    await transaction((q, after) => adminSetPartnerOnline(q, after, a, parse(uuid, partnerId), Boolean(online)));
  }, { message: online ? "Partner marked online" : "Partner marked offline" });
}

// ---------------- promotions ----------------
export async function savePromotionAction(input: unknown) {
  return run(async () => {
    const a = await admin();
    const v = parse(promotionSchema, input);
    const startsAt = fromIstInput(v.startsAt);
    const endsAt = v.endsAt ? fromIstInput(v.endsAt) : null;
    if (!startsAt) throw badRequest("Choose a start date and time.");
    return transaction((q, after) =>
      upsertPromotion(q, after, a, {
        id: v.id, code: v.code, title: v.title, description: v.description ?? null, discountType: v.discountType, discountValue: v.discountValue,
        maxDiscount: v.discountType === "percent" ? (v.maxDiscount ?? null) : null, minOrderValue: v.minOrderValue, startsAt, endsAt,
        usageLimitTotal: v.usageLimitTotal ?? null, usageLimitPerUser: v.usageLimitPerUser, campusId: v.campusId ?? null, outletId: v.outletId ?? null, isActive: v.isActive,
      }),
    );
  }, { message: "Promotion saved" });
}

export async function togglePromotionAction(id: string, active: boolean) {
  return run(async () => {
    const a = await admin();
    await transaction((q, after) => togglePromotion(q, after, a, parse(uuid, id), Boolean(active)));
  }, { message: active ? "Promotion activated" : "Promotion paused" });
}

// ---------------- settings ----------------
export async function saveSettingsAction(changes: unknown) {
  return run(async () => {
    const a = await admin();
    const v = parse(settingsSchema, changes);
    for (const k of Object.keys(v)) if (!(k in DEFAULT_SETTINGS)) throw badRequest(`Unknown setting ${k}.`);
    return transaction((q, after) => saveSettings(q, after, a, v as Partial<Record<SettingKey, number | boolean>>));
  }, { message: "Settings saved" });
}

/**
 * Wipe and re-seed the demo database. Admin-only, needs the typed
 * confirmation, and on Supabase additionally requires ALLOW_DEMO_RESET=true
 * so a shared project can't be wiped by accident.
 */
export async function resetDemoAction(confirmation: string) {
  return run(async () => {
    const a = await admin();
    if (confirmation !== "RESET") throw badRequest('Type RESET to confirm.');
    const db = await getDb();
    if (isSupabaseDb()) {
      if (process.env.ALLOW_DEMO_RESET !== "true") throw forbidden("Demo reset is disabled on this deployment. Set ALLOW_DEMO_RESET=true to enable it.");
      await resetDemoData(db, { createAuthUser: supabaseAuthUserFactory(), keepAuthUsers: true });
    } else {
      await resetDemoData(db, { keepAuthUsers: true });
    }
    // Demo identities keep their ids, so the acting admin is normally still present.
    const still = await db.one<{ id: string }>(`select id from profiles where id = $1`, [a.id]);
    await audit(db, still ? a : null, "demo.reset", "platform", null, { metadata: { by: a.email } });
    publish({ type: "demo.reset", userIds: [], roles: ["student", "merchant", "admin", "delivery_partner"] });
  }, { message: "Demo data reset" });
}
