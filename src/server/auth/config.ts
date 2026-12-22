import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

/**
 * Auth provider selection.
 *  supabase: NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY + DATABASE_URL
 *  local:    everything else (demo mode; users in the local database)
 */
export function authMode(): "supabase" | "local" {
  return process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.DATABASE_URL ? "supabase" : "local";
}

export const SESSION_COOKIE = "gc_session";

let cachedSecret: Uint8Array | null = null;

/**
 * Secret for signing local session cookies. Set SESSION_SECRET in any
 * shared deployment. For local development a random secret is generated
 * once and kept in .data/ so sessions survive restarts.
 */
export function sessionSecret(): Uint8Array {
  if (cachedSecret) return cachedSecret;
  let secret = process.env.SESSION_SECRET;
  if (!secret) {
    const file = path.join(process.env.VERCEL ? "/tmp" : path.join(process.cwd(), ".data"), "session-secret");
    try {
      secret = fs.readFileSync(file, "utf8").trim();
    } catch {
      secret = randomBytes(32).toString("base64url");
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, secret, { mode: 0o600 });
      } catch {
        /* read-only FS: keep in memory */
      }
    }
  }
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  cachedSecret = new TextEncoder().encode(secret);
  return cachedSecret;
}
