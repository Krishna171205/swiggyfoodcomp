import { getActor } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { merchantContext } from "@/server/services/merchant";
import { ordersExport, outletPerformance, rangeDays, toCsv, topItems, offerRedemptions, type Scope } from "@/server/services/analytics";
import { auditLogs } from "@/server/services/admin";

export const dynamic = "force-dynamic";

const REPORTS = ["orders", "items", "outlets", "promotions", "audit"] as const;
type Report = (typeof REPORTS)[number];
const ADMIN_ONLY: Report[] = ["outlets", "promotions", "audit"];

export async function GET(req: Request, ctx: { params: Promise<{ report: string }> }) {
  const { report } = await ctx.params;
  if (!(REPORTS as readonly string[]).includes(report)) return new Response("Unknown report", { status: 404 });
  const actor = await getActor();
  if (!actor) return new Response("Sign in required", { status: 401 });
  if (actor.role !== "admin" && actor.role !== "merchant") return new Response("Forbidden", { status: 403 });
  if (ADMIN_ONLY.includes(report as Report) && actor.role !== "admin") return new Response("Forbidden", { status: 403 });

  const url = new URL(req.url);
  const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days")) || 30));
  const db = await getDb();
  const scope: Scope = { ...rangeDays(days) };
  const outletId = url.searchParams.get("outlet");
  const campusId = url.searchParams.get("campus");
  if (actor.role === "merchant") {
    // Merchants export only an outlet they manage.
    const mine = await merchantContext(db, actor);
    if (!outletId || !mine.outlets.some((o) => o.id === outletId)) return new Response("Forbidden", { status: 403 });
    scope.outletId = outletId;
  } else {
    if (outletId && /^[0-9a-f-]{36}$/i.test(outletId)) scope.outletId = outletId;
    if (campusId && /^[0-9a-f-]{36}$/i.test(campusId)) scope.campusId = campusId;
  }

  let rows: Record<string, unknown>[];
  switch (report as Report) {
    case "orders":
      rows = await ordersExport(db, scope);
      break;
    case "items":
      rows = await topItems(db, scope, 500);
      break;
    case "outlets":
      rows = await outletPerformance(db, scope);
      break;
    case "promotions":
      rows = await offerRedemptions(db, scope);
      break;
    case "audit":
      rows = (await auditLogs(db, { limit: 5000 })).map((a) => ({ ...a }));
      break;
  }
  const csv = toCsv(rows) || "no rows in this range\n";
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="grabbit-${report}-${days}d-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
