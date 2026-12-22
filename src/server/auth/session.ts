import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { getDb } from "../db";
import type { Actor } from "../actor";
import { AppError } from "../errors";
import { ROLE_HOME, type Role } from "@/lib/constants";
import { authMode, SESSION_COOKIE, sessionSecret } from "./config";
import { verifyPassword, hashPassword } from "./password";
import { supabaseAdmin, supabaseServer } from "./supabase";

const SESSION_DAYS = 7;

// ---------------------------------------------------------------------
// Who is calling?
// ---------------------------------------------------------------------
async function currentUserId(): Promise<string | null> {
  if (authMode() === "supabase") {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    return data.user?.id ?? null;
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** The signed-in user, with role and status read from the database (never from the cookie). Memoised per request. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const userId = await currentUserId();
  if (!userId) return null;
  const db = await getDb();
  const p = await db.one<{ id: string; role: Role; email: string; full_name: string; campus_id: string | null; status: string }>(
    `select id, role, email, full_name, campus_id, status from profiles where id = $1`,
    [userId],
  );
  if (!p || p.status !== "active") return null;
  return { id: p.id, role: p.role, email: p.email, fullName: p.full_name, campusId: p.campus_id };
});

/** For pages: redirect to login, or to the user's own area if the role doesn't match. */
export async function requireActor(roles?: Role[], next?: string): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (roles && !roles.includes(actor.role)) redirect(`${ROLE_HOME[actor.role]}?denied=1`);
  return actor;
}

/** For server actions / route handlers: throw instead of redirecting. */
export async function actorFor(roles?: Role[]): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw new AppError("Please sign in to continue.", "unauthenticated");
  if (roles && !roles.includes(actor.role)) throw new AppError("Your account can't do that.", "forbidden");
  return actor;
}

// ---------------------------------------------------------------------
// Sign in / out
// ---------------------------------------------------------------------
async function setLocalSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(sessionSecret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !process.env.ALLOW_INSECURE_COOKIES,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export interface SignInResult {
  userId: string;
  role: Role;
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const db = await getDb();
  const normalized = email.trim().toLowerCase();
  let userId: string;
  if (authMode() === "supabase") {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.signInWithPassword({ email: normalized, password });
    if (error || !data.user) throw new AppError("Email or password is incorrect.", "unauthenticated");
    userId = data.user.id;
  } else {
    const u = await db.one<{ id: string; encrypted_password: string }>(`select id, encrypted_password from auth.users where lower(email) = $1`, [normalized]);
    // Verify even when the user is missing so timing doesn't reveal which emails exist.
    const ok = await verifyPassword(password, u?.encrypted_password ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    if (!u || !ok) throw new AppError("Email or password is incorrect.", "unauthenticated");
    userId = u.id;
    await db.query(`update auth.users set last_sign_in_at = now() where id = $1`, [userId]);
  }
  const p = await db.one<{ role: Role; status: string }>(`select role, status from profiles where id = $1`, [userId]);
  if (!p) throw new AppError("This account has no Grabbit Campus profile.", "unauthenticated");
  if (p.status !== "active") {
    await signOut();
    throw new AppError("This account is suspended. Contact campus support.", "forbidden");
  }
  if (authMode() === "local") await setLocalSession(userId);
  await db.query(`update profiles set last_seen_at = now() where id = $1`, [userId]);
  if (p.role === "admin") {
    await db.query(`insert into audit_logs(actor_id, actor_role, action, entity_type, entity_id) values ($1, 'admin', 'admin.login', 'profile', $2)`, [userId, userId]);
  }
  return { userId, role: p.role };
}

export async function signOut() {
  if (authMode() === "supabase") {
    const sb = await supabaseServer();
    await sb.auth.signOut();
  }
  (await cookies()).delete(SESSION_COOKIE);
}

/** Create the auth identity (local table or Supabase Auth) and return its id. */
export async function createAuthIdentity(email: string, password: string, fullName: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (authMode() === "supabase") {
    const { data, error } = await supabaseAdmin().auth.admin.createUser({ email: normalized, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error || !data.user) {
      throw new AppError(/already/i.test(error?.message ?? "") ? "An account with this email already exists." : "Couldn't create the account.", "conflict");
    }
    return data.user.id;
  }
  const db = await getDb();
  const exists = await db.one(`select 1 from auth.users where lower(email) = $1`, [normalized]);
  if (exists) throw new AppError("An account with this email already exists.", "conflict");
  const id = crypto.randomUUID();
  await db.query(`insert into auth.users(id, email, encrypted_password, raw_user_meta_data) values ($1, $2, $3, $4::jsonb)`, [id, normalized, await hashPassword(password), JSON.stringify({ full_name: fullName })]);
  return id;
}

export async function requestPasswordReset(email: string): Promise<"sent" | "unavailable"> {
  if (authMode() !== "supabase") return "unavailable";
  const sb = await supabaseServer();
  await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/login` });
  return "sent";
}
