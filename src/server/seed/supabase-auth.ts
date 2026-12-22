import { createClient } from "@supabase/supabase-js";
import type { CreateAuthUser } from "./index";

/**
 * Supabase Auth user factory for seeding / demo reset. Demo identities are
 * reused when they already exist (Auth users survive a reset of the public
 * schema), otherwise created with a confirmed email. Uses the service-role
 * key, so it must only ever run on the server or in a local script.
 *
 * Deliberately free of `server-only` / `next/*` imports so scripts/db.ts can
 * use it outside Next.js.
 */
export function supabaseAuthUserFactory(): CreateAuthUser {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required to seed Supabase Auth users.");
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  let existing: Map<string, string> | null = null;

  async function load() {
    const map = new Map<string, string>();
    for (let page = 1; page < 50; page++) {
      const { data, error } = await admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error(`Couldn't list Supabase users: ${error.message}`);
      for (const u of data.users) if (u.email) map.set(u.email.toLowerCase(), u.id);
      if (data.users.length < 1000) break;
    }
    return map;
  }

  return async (email, password, meta) => {
    existing ??= await load();
    const normalized = email.toLowerCase();
    const found = existing.get(normalized);
    if (found) {
      // Keep the documented demo password working after a reset.
      await admin.updateUserById(found, { password, user_metadata: meta });
      return found;
    }
    const { data, error } = await admin.createUser({ email: normalized, password, email_confirm: true, user_metadata: meta });
    if (error || !data.user) throw new Error(`Couldn't create Supabase user ${normalized}: ${error?.message ?? "unknown error"}`);
    existing.set(normalized, data.user.id);
    return data.user.id;
  };
}
