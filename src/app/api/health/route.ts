import { getDb, isSupabaseDb } from "@/server/db";
import { authMode } from "@/server/auth/config";

export const dynamic = "force-dynamic";

/** Liveness + database check. Reveals no data, only which modes are active. */
export async function GET() {
  const started = Date.now();
  try {
    const db = await getDb();
    await db.one(`select 1 as ok`);
    return Response.json(
      { status: "ok", database: isSupabaseDb() ? "supabase" : "pglite", auth: authMode(), latencyMs: Date.now() - started },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json({ status: "error", database: isSupabaseDb() ? "supabase" : "pglite" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
