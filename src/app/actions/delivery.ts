"use server";

import { z } from "zod";
import { actorFor } from "@/server/auth/session";
import { run } from "@/server/action";
import { parse } from "@/server/validate";
import { badRequest } from "@/server/errors";
import { transaction } from "@/server/services/tx";
import { acceptFromPool, partnerAdvance, reportFailure, reportIssue, respondToOffer, setOnline, simulateProgress, verifyDeliveryOtp } from "@/server/services/delivery";

const partner = () => actorFor(["delivery_partner"]);
const uuid = z.uuid();
const text = (v: unknown, what: string) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw badRequest(`Give ${what}.`);
  return s.slice(0, 300);
};

export async function setOnlineAction(online: boolean) {
  return run(async () => {
    const a = await partner();
    await transaction((q, after) => setOnline(q, after, a, Boolean(online)));
  }, { message: online ? "You're online — new requests will appear here" : "You're offline" });
}

export async function acceptRequestAction(orderId: string) {
  return run(async () => {
    const a = await partner();
    return transaction((q, after) => acceptFromPool(q, after, a, parse(uuid, orderId)));
  }, { message: "Job accepted — head to the outlet" });
}

export async function respondToOfferAction(assignmentId: string, accept: boolean, reason?: string | null) {
  return run(async () => {
    const a = await partner();
    const r = accept ? null : text(reason, "a reason for declining");
    await transaction((q, after) => respondToOffer(q, after, a, parse(uuid, assignmentId), Boolean(accept), r));
  }, { message: accept ? "Job accepted — head to the outlet" : "Offer declined" });
}

export async function advanceAction(assignmentId: string, to: "at_merchant" | "en_route" | "at_customer") {
  return run(async () => {
    const a = await partner();
    const step = parse(z.enum(["at_merchant", "en_route", "at_customer"]), to);
    await transaction((q, after) => partnerAdvance(q, after, a, parse(uuid, assignmentId), step));
  });
}

export async function simulateProgressAction(assignmentId: string) {
  return run(async () => {
    const a = await partner();
    await transaction((q, after) => simulateProgress(q, after, a, parse(uuid, assignmentId)));
  });
}

export async function verifyOtpAction(assignmentId: string, otp: string) {
  return run(async () => {
    const a = await partner();
    const code = typeof otp === "string" ? otp.trim() : "";
    if (!/^\d{4}$/.test(code)) throw badRequest("Enter the 4-digit OTP from the customer.");
    // The transaction commits a wrong attempt; then we report it as an error.
    const r = await transaction((q, after) => verifyDeliveryOtp(q, after, a, parse(uuid, assignmentId), code));
    if (!r.ok) throw badRequest(r.message);
    return r.message;
  });
}

export async function reportFailureAction(assignmentId: string, reason: string) {
  return run(async () => {
    const a = await partner();
    await transaction((q, after) => reportFailure(q, after, a, parse(uuid, assignmentId), text(reason, "a reason")));
  }, { message: "Reported. Return the food to the outlet counter." });
}

export async function reportIssueAction(assignmentId: string, issue: string) {
  return run(async () => {
    const a = await partner();
    await transaction((q, after) => reportIssue(q, after, a, parse(uuid, assignmentId), text(issue, "a short description")));
  }, { message: "Campus support and the outlet have been notified" });
}
