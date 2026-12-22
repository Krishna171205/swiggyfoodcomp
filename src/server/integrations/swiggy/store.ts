import "server-only";
import type { Queryable } from "../../db";
import { seal, unseal } from "./crypto";
import type { TokenSet } from "./oauth";

/** Server-only persistence for Swiggy OAuth clients and per-student tokens (sealed with AES-256-GCM). */

export interface StoredClient {
  clientId: string;
  clientSecret?: string;
}

export interface Connection extends TokenSet {
  issuer: string;
  clientId: string;
  redirectUri: string;
  connectedAt: Date;
}

export async function getClient(q: Queryable, issuer: string, redirectUri: string): Promise<StoredClient | null> {
  const r = await q.one<{ client_id: string; client_secret_enc: string | null }>(`select client_id, client_secret_enc from swiggy_oauth_clients where issuer = $1 and redirect_uri = $2`, [issuer, redirectUri]);
  if (!r) return null;
  try {
    return { clientId: r.client_id, clientSecret: r.client_secret_enc ? unseal(r.client_secret_enc) : undefined };
  } catch {
    return null; // sealed under an old secret: register again
  }
}

export async function saveClient(q: Queryable, issuer: string, redirectUri: string, c: StoredClient) {
  await q.query(
    `insert into swiggy_oauth_clients(issuer, redirect_uri, client_id, client_secret_enc) values ($1, $2, $3, $4)
     on conflict (issuer, redirect_uri) do update set client_id = excluded.client_id, client_secret_enc = excluded.client_secret_enc, created_at = now()`,
    [issuer, redirectUri, c.clientId, c.clientSecret ? seal(c.clientSecret) : null],
  );
}

export async function getConnection(q: Queryable, userId: string): Promise<Connection | null> {
  const r = await q.one<{ issuer: string; client_id: string; redirect_uri: string; access_token_enc: string; refresh_token_enc: string | null; expires_at: Date | null; scope: string | null; connected_at: Date }>(
    `select issuer, client_id, redirect_uri, access_token_enc, refresh_token_enc, expires_at, scope, connected_at from swiggy_connections where user_id = $1`,
    [userId],
  );
  if (!r) return null;
  try {
    return {
      issuer: r.issuer,
      clientId: r.client_id,
      redirectUri: r.redirect_uri,
      accessToken: unseal(r.access_token_enc),
      refreshToken: r.refresh_token_enc ? unseal(r.refresh_token_enc) : null,
      expiresAt: r.expires_at ? new Date(r.expires_at) : null,
      scope: r.scope,
      connectedAt: new Date(r.connected_at),
    };
  } catch {
    // The server secret changed, so these tokens can't be used. Drop them; the student reconnects.
    await deleteConnection(q, userId);
    return null;
  }
}

export async function saveConnection(q: Queryable, userId: string, c: Omit<Connection, "connectedAt">) {
  await q.query(
    `insert into swiggy_connections(user_id, issuer, client_id, redirect_uri, access_token_enc, refresh_token_enc, expires_at, scope)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (user_id) do update set issuer = excluded.issuer, client_id = excluded.client_id, redirect_uri = excluded.redirect_uri,
       access_token_enc = excluded.access_token_enc, refresh_token_enc = excluded.refresh_token_enc, expires_at = excluded.expires_at,
       scope = excluded.scope, updated_at = now()`,
    [userId, c.issuer, c.clientId, c.redirectUri, seal(c.accessToken), c.refreshToken ? seal(c.refreshToken) : null, c.expiresAt, c.scope],
  );
}

export async function deleteConnection(q: Queryable, userId: string) {
  await q.query(`delete from swiggy_connections where user_id = $1`, [userId]);
}

export async function connectionSince(q: Queryable, userId: string): Promise<Date | null> {
  const r = await q.one<{ connected_at: Date }>(`select connected_at from swiggy_connections where user_id = $1`, [userId]);
  return r ? new Date(r.connected_at) : null;
}

export async function connectedCount(q: Queryable): Promise<number> {
  const r = await q.one<{ n: number }>(`select count(*)::int as n from swiggy_connections`);
  return Number(r?.n ?? 0);
}
