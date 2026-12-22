"use server";

import { redirect } from "next/navigation";
import { AppError } from "@/server/errors";
import { signIn, signOut, requestPasswordReset } from "@/server/auth/session";
import { registerMerchant, registerStudent } from "@/server/auth/register";
import { demoPassword } from "@/server/auth/password";
import { getDb } from "@/server/db";
import { getSettings } from "@/server/services/platform";
import { str, optStr } from "@/server/action";
import { ROLE_HOME, type Role } from "@/lib/constants";

export interface FormState {
  error?: string;
  message?: string;
  fields?: Record<string, string>;
}

/** Only same-site relative paths (never "//host"), and never into another role's area. */
function safeNext(next: string | null, role: Role): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return ROLE_HOME[role];
  const areaRole = ({ merchant: "merchant", admin: "admin", delivery: "delivery_partner" } as Record<string, Role>)[next.split(/[/?#]/)[1] ?? ""];
  if (areaRole) return areaRole === role ? next : ROLE_HOME[role];
  return role === "student" ? next : ROLE_HOME[role];
}

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").trim();
  const password = str(fd, "password");
  if (!email || !password) return { error: "Enter your email and password.", fields: { email } };
  let dest: string;
  try {
    const r = await signIn(email, password);
    dest = safeNext(optStr(fd, "next"), r.role);
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, fields: { email } };
    console.error("[grabbit] login failed", e);
    return { error: "Couldn't sign you in right now. Please try again.", fields: { email } };
  }
  redirect(dest);
}

const DEMO_EMAIL: Record<Role, string> = {
  student: "student@grabbit.demo",
  merchant: "merchant@grabbit.demo",
  admin: "admin@grabbit.demo",
  delivery_partner: "delivery@grabbit.demo",
};

/** One-click demo sign-in. Disabled when an admin turns demo mode off (or DEMO_LOGIN=off). */
export async function demoLoginAction(role: Role, next?: string | null): Promise<FormState> {
  if (!(role in DEMO_EMAIL)) return { error: "Unknown demo role." };
  const settings = await getSettings(await getDb());
  if (!settings.demo_mode || process.env.DEMO_LOGIN === "off") return { error: "Demo sign-in is turned off on this deployment." };
  let dest: string;
  try {
    const r = await signIn(DEMO_EMAIL[role], demoPassword());
    dest = safeNext(next ?? null, r.role);
  } catch (e) {
    if (e instanceof AppError) return { error: `${e.message} (Has the demo data been seeded?)` };
    console.error("[grabbit] demo login failed", e);
    return { error: "Demo sign-in failed. Try resetting demo data." };
  }
  redirect(dest);
}

export async function logoutAction() {
  await signOut();
  redirect("/login?signedout=1");
}

export async function registerStudentAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const fields = { fullName: str(fd, "fullName"), email: str(fd, "email"), studentId: str(fd, "studentId"), campusId: str(fd, "campusId") };
  try {
    await registerStudent({ fullName: fields.fullName, email: fields.email, password: str(fd, "password"), studentId: optStr(fd, "studentId"), campusId: fields.campusId });
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, fields };
    console.error("[grabbit] registration failed", e);
    return { error: "Couldn't create your account. Please try again.", fields };
  }
  redirect("/?welcome=1");
}

export async function registerMerchantAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const fields = {
    fullName: str(fd, "fullName"), email: str(fd, "email"), phone: str(fd, "phone"), businessName: str(fd, "businessName"), businessCategory: str(fd, "businessCategory"),
    proposedLocation: str(fd, "proposedLocation"), operatingHours: str(fd, "operatingHours"), cuisines: str(fd, "cuisines"), campusId: str(fd, "campusId"),
  };
  const fulfilment = (["pickup", "delivery"] as const).filter((f) => fd.get(`fulfil_${f}`) === "on");
  try {
    await registerMerchant({
      ...fields, password: str(fd, "password"), proposedLocation: optStr(fd, "proposedLocation"), operatingHours: optStr(fd, "operatingHours"),
      fulfilment, cuisines: fields.cuisines.split(",").map((c) => c.trim()).filter(Boolean),
    });
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, fields };
    console.error("[grabbit] merchant application failed", e);
    return { error: "Couldn't submit your application. Please try again.", fields };
  }
  redirect("/merchant?applied=1");
}

export async function forgotPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address.", fields: { email } };
  const r = await requestPasswordReset(email);
  if (r === "unavailable") {
    return { message: "Password reset emails need Supabase Auth, which isn't configured on this demo deployment. Demo accounts use the shared password from the README — or use the one-click demo sign-in." };
  }
  return { message: "If an account exists for that email, a reset link is on its way." };
}
