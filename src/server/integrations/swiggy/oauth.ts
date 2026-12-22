import "server-only";
import { swiggyBaseUrl } from "./config";
import { SwiggyError } from "./mcp";

/**
 * Swiggy sign-in: OAuth 2.1 authorization code + PKCE (S256), endpoints read
 * from Swiggy's RFC 8414 metadata. Token requests use JSON bodies, as Swiggy's
 * "Authenticate" docs specify. Grabbit never sees the user's phone number or
 * OTP: that happens on Swiggy's own page.
 */
export interface AuthServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  scopes_supported?: string[];
}

export interface TokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scope: string | null;
}

export const SWIGGY_SCOPE = "mcp:tools";

let metaCache: { base: string; at: number; meta: AuthServerMetadata } | null = null;

export async function authServerMetadata(): Promise<AuthServerMetadata> {
  const base = swiggyBaseUrl();
  if (metaCache && metaCache.base === base && Date.now() - metaCache.at < 60 * 60_000) return metaCache.meta;
  let res: Response;
  try {
    res = await fetch(`${base}/.well-known/oauth-authorization-server`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch {
    throw new SwiggyError("Couldn't reach Swiggy's sign-in service.", "unavailable");
  }
  if (!res.ok) throw new SwiggyError(`Swiggy's sign-in service returned HTTP ${res.status}.`, "unavailable");
  const meta = (await res.json().catch(() => ({}))) as Partial<AuthServerMetadata>;
  if (!meta.issuer || !meta.authorization_endpoint || !meta.token_endpoint) throw new SwiggyError("Swiggy's sign-in metadata is incomplete.", "protocol");
  metaCache = { base, at: Date.now(), meta: meta as AuthServerMetadata };
  return metaCache.meta;
}

/** Dynamic Client Registration (RFC 7591) at Swiggy's registration endpoint. */
export async function registerClient(meta: AuthServerMetadata, redirectUri: string): Promise<{ clientId: string; clientSecret?: string }> {
  if (!meta.registration_endpoint) throw new SwiggyError("Swiggy doesn't offer client registration here; set SWIGGY_MCP_CLIENT_ID.", "protocol");
  let res: Response;
  try {
    res = await fetch(meta.registration_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_name: "Grabbit Campus (concept prototype)",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: SWIGGY_SCOPE,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new SwiggyError("Couldn't reach Swiggy's sign-in service.", "unavailable");
  }
  const json = (await res.json().catch(() => ({}))) as { client_id?: unknown; client_secret?: unknown; error_description?: unknown };
  if (!res.ok || typeof json.client_id !== "string") {
    throw new SwiggyError(`Swiggy declined to register this app${typeof json.error_description === "string" ? `: ${json.error_description}` : ` (HTTP ${res.status})`}.`, "protocol");
  }
  return { clientId: json.client_id, clientSecret: typeof json.client_secret === "string" ? json.client_secret : undefined };
}

export function authorizeUrl(meta: AuthServerMetadata, p: { clientId: string; redirectUri: string; challenge: string; state: string }): string {
  const url = new URL(meta.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
    state: p.state,
    scope: SWIGGY_SCOPE,
  }).toString();
  return url.toString();
}

async function tokenRequest(meta: AuthServerMetadata, body: Record<string, string>, clientSecret?: string): Promise<TokenSet> {
  let res: Response;
  try {
    res = await fetch(meta.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(clientSecret ? { ...body, client_secret: clientSecret } : body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new SwiggyError("Couldn't reach Swiggy's sign-in service.", "unavailable");
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof json.access_token !== "string") {
    // invalid_grant / invalid_request: the code or refresh token is spent. Re-authorise, don't retry.
    const kind = res.status === 400 || res.status === 401 || json.error === "invalid_grant" ? "reauth" : "unavailable";
    throw new SwiggyError(typeof json.error_description === "string" ? json.error_description : "Swiggy didn't issue a sign-in token.", kind);
  }
  const expiresIn = Number(json.expires_in);
  return {
    accessToken: json.access_token,
    refreshToken: typeof json.refresh_token === "string" ? json.refresh_token : null,
    expiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : null,
    scope: typeof json.scope === "string" ? json.scope : null,
  };
}

export function exchangeCode(meta: AuthServerMetadata, p: { code: string; verifier: string; redirectUri: string; clientId: string; clientSecret?: string }) {
  return tokenRequest(meta, { grant_type: "authorization_code", code: p.code, code_verifier: p.verifier, redirect_uri: p.redirectUri, client_id: p.clientId }, p.clientSecret);
}

/** Refresh tokens rotate: persist the new one every time. */
export function refreshTokens(meta: AuthServerMetadata, p: { refreshToken: string; clientId: string; clientSecret?: string }) {
  return tokenRequest(meta, { grant_type: "refresh_token", refresh_token: p.refreshToken, client_id: p.clientId }, p.clientSecret);
}

/** Best effort: end the Swiggy session (POST /auth/logout with the user's token). */
export async function logout(accessToken: string): Promise<void> {
  try {
    await fetch(`${swiggyBaseUrl()}/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store", signal: AbortSignal.timeout(5000) });
  } catch {
    /* the local tokens are deleted either way */
  }
}

/** Cheap reachability check for the admin status panel (cached with the metadata). */
export async function swiggyReachable(): Promise<{ ok: boolean; detail: string }> {
  try {
    const meta = await authServerMetadata();
    return { ok: true, detail: `Sign-in metadata OK (${meta.issuer}); client registration ${meta.registration_endpoint ? "available" : "not offered"}.` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : "Unreachable" };
  }
}
