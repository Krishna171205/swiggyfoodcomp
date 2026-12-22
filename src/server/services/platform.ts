import type { Queryable } from "../db";
import type { Actor } from "../actor";
import type { Role } from "@/lib/constants";
import { DEFAULT_SETTINGS, type SettingKey, type Settings } from "@/lib/settings";
import { publish } from "../realtime/bus";
import type { After } from "./tx";

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------
export async function getSettings(q: Queryable): Promise<Settings> {
  const rows = await q.query<{ key: string; value: unknown }>(`select key, value from platform_settings`);
  const s = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (r.key in s) s[r.key] = r.value;
  return s as Settings;
}

export async function setSetting(q: Queryable, actor: Actor, key: SettingKey, value: number | boolean) {
  await q.query(
    `insert into platform_settings(key, value, updated_by, updated_at) values ($1, $2::jsonb, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [key, JSON.stringify(value), actor.id],
  );
}

// ---------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------
export async function audit(
  q: Queryable,
  actor: Pick<Actor, "id" | "role"> | null,
  action: string,
  entityType: string,
  entityId: string | null,
  data: { before?: unknown; after?: unknown; metadata?: unknown } = {},
) {
  await q.query(
    `insert into audit_logs(actor_id, actor_role, action, entity_type, entity_id, before_data, after_data, metadata)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb)`,
    [
      actor?.id ?? null,
      actor?.role ?? "system",
      action,
      entityType,
      entityId,
      data.before === undefined ? null : JSON.stringify(data.before),
      data.after === undefined ? null : JSON.stringify(data.after),
      data.metadata === undefined ? null : JSON.stringify(data.metadata),
    ],
  );
}

// ---------------------------------------------------------------------
// Notifications + live events
// ---------------------------------------------------------------------
export interface NotificationInput {
  kind: string;
  title: string;
  body?: string;
  link?: string;
  orderId?: string | null;
}

/** Store notifications for `userIds` and push them live after commit. */
export async function notify(q: Queryable, after: After, userIds: (string | null | undefined)[], n: NotificationInput) {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x)))];
  if (!ids.length) return;
  await q.query(
    `insert into notifications(user_id, kind, title, body, link, order_id)
     select u, $2, $3, $4, $5, $6 from unnest($1::uuid[]) as u`,
    [ids, n.kind, n.title, n.body ?? null, n.link ?? null, n.orderId ?? null],
  );
  after(() => publish({ type: "notification", userIds: ids, roles: [], title: n.title, body: n.body, link: n.link, toast: true }));
}

/** Silent refresh signal for dashboards that watch shared state. */
export function signal(after: After, type: string, target: { userIds?: (string | null | undefined)[]; roles?: Role[] }) {
  const userIds = [...new Set((target.userIds ?? []).filter((x): x is string => Boolean(x)))];
  after(() => publish({ type, userIds, roles: target.roles ?? [], toast: false }));
}

export async function outletStaffIds(q: Queryable, outletId: string): Promise<string[]> {
  const rows = await q.query<{ profile_id: string }>(`select profile_id from outlet_staff where outlet_id = $1`, [outletId]);
  return rows.map((r) => r.profile_id);
}

export async function adminIds(q: Queryable): Promise<string[]> {
  const rows = await q.query<{ id: string }>(`select id from profiles where role = 'admin' and status = 'active'`);
  return rows.map((r) => r.id);
}
