import "server-only";
import { swiggyBaseUrl } from "./config";
import { sha256 } from "./crypto";

/**
 * Minimal MCP client for Swiggy's servers: JSON-RPC 2.0 over Streamable HTTP
 * in Swiggy's stateless JSON mode (no session id; every request carries the
 * user's Bearer token). Plain JSON responses are expected; an SSE-framed
 * response is also understood.
 */

/**
 * The only Swiggy tools this app may call, all read-only per Swiggy's tool
 * reference. Tools that edit a cart, place, confirm or pay for an order, or
 * change saved addresses are refused here, before any request leaves the
 * server, so the prototype can never create a real Swiggy transaction.
 */
export const READ_ONLY_TOOLS = new Set(["search_restaurants", "search_menu", "get_restaurant_menu", "track_food_order", "get_food_delivery_status"]);

export type SwiggyServer = "food";

export type SwiggyErrorKind = "auth" | "reauth" | "rate_limited" | "unavailable" | "tool" | "blocked" | "protocol";

export class SwiggyError extends Error {
  constructor(
    message: string,
    readonly kind: SwiggyErrorKind,
    readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = "SwiggyError";
  }
}

const PROTOCOL_VERSION = "2025-06-18";
const CLIENT_INFO = { name: "grabbit-campus", version: "1.0.0" };
let rpcId = 1;

interface RpcMessage {
  jsonrpc?: string;
  id?: number | string | null;
  result?: unknown;
  error?: { code: number; message: string };
}

async function post(url: string, token: string, body: Record<string, unknown>, protocolVersion?: string): Promise<Response> {
  try {
    return await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
        ...(protocolVersion ? { "MCP-Protocol-Version": protocolVersion } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new SwiggyError("Swiggy didn't respond in time. Try again in a moment.", "unavailable");
  }
}

function httpError(res: Response): SwiggyError | null {
  if (res.status === 401) return new SwiggyError("Your Swiggy sign-in has expired.", "auth");
  // 403: scope too narrow; 419: session revoked. Both need a fresh sign-in.
  if (res.status === 403 || res.status === 419) return new SwiggyError("Swiggy needs you to sign in again.", "reauth");
  if (res.status === 429) return new SwiggyError("Swiggy is busy right now. Try again in a moment.", "rate_limited", Number(res.headers.get("retry-after")) || undefined);
  if (!res.ok) return new SwiggyError(`Swiggy is unavailable (HTTP ${res.status}).`, "unavailable");
  return null;
}

async function readMessage(res: Response, id: number): Promise<RpcMessage> {
  const text = await res.text();
  if ((res.headers.get("content-type") ?? "").includes("text/event-stream")) {
    for (const event of text.split(/\r?\n\r?\n/)) {
      const data = event
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (!data) continue;
      try {
        const m = JSON.parse(data) as RpcMessage;
        if (m && m.id === id) return m;
      } catch {
        /* not JSON: skip */
      }
    }
    throw new SwiggyError("Swiggy sent a response this app couldn't read.", "protocol");
  }
  try {
    return JSON.parse(text) as RpcMessage;
  } catch {
    throw new SwiggyError("Swiggy sent a response this app couldn't read.", "protocol");
  }
}

async function request(url: string, token: string, method: string, params: unknown, protocolVersion?: string): Promise<unknown> {
  const id = rpcId++;
  const res = await post(url, token, { jsonrpc: "2.0", id, method, params }, protocolVersion);
  const err = httpError(res);
  if (err) throw err;
  const msg = await readMessage(res, id);
  if (msg.error) {
    if (msg.error.code === -32001) throw new SwiggyError("Your Swiggy sign-in has expired.", "auth");
    if (msg.error.code === -32000 && /rate|too many/i.test(msg.error.message)) throw new SwiggyError("Swiggy is busy right now. Try again in a moment.", "rate_limited");
    throw new SwiggyError(msg.error.message || "Swiggy reported an error.", "protocol");
  }
  return msg.result;
}

// The lifecycle Swiggy documents (initialize, then notifications/initialized)
// runs once per token per server process; the server itself keeps no session.
const ready = new Map<string, { until: number; version: string }>();

async function ensureInitialized(url: string, token: string): Promise<string> {
  const k = sha256(`${url}\n${token}`);
  const hit = ready.get(k);
  if (hit && hit.until > Date.now()) return hit.version;
  const result = (await request(url, token, "initialize", { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO })) as { protocolVersion?: string } | undefined;
  const version = typeof result?.protocolVersion === "string" ? result.protocolVersion : PROTOCOL_VERSION;
  const note = await post(url, token, { jsonrpc: "2.0", method: "notifications/initialized" }, version);
  const err = note.status === 202 || note.ok ? null : httpError(note);
  if (err && err.kind !== "unavailable") throw err;
  if (ready.size > 500) ready.clear();
  ready.set(k, { until: Date.now() + 10 * 60_000, version });
  return version;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Swiggy returns tool data in `structuredContent` (Food always does) and a
 * readable summary in `content`. Fall back to a JSON text block; treat
 * `isError` or `success: false` as failure.
 */
export function toolPayload(result: unknown): Record<string, unknown> {
  const r = isObj(result) ? result : {};
  const text = Array.isArray(r.content) ? (r.content as { type?: string; text?: unknown }[]).find((c) => c?.type === "text" && typeof c.text === "string")?.text : undefined;
  let data: unknown = r.structuredContent;
  if (data === undefined && typeof text === "string") {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }
  if (r.isError === true || (isObj(data) && data.success === false)) {
    const fromData = isObj(data) && isObj(data.error) && typeof data.error.message === "string" ? data.error.message : null;
    throw new SwiggyError((fromData || (typeof text === "string" && text) || "Swiggy couldn't complete that request.").slice(0, 300), "tool");
  }
  if (!isObj(data)) return {};
  // Some responses nest the payload under `data`.
  return isObj(data.data) ? { ...data, ...data.data } : data;
}

export async function callTool(token: string, tool: string, args: Record<string, unknown>, server: SwiggyServer = "food"): Promise<Record<string, unknown>> {
  if (!READ_ONLY_TOOLS.has(tool)) throw new SwiggyError(`"${tool}" is not on Grabbit's read-only list of Swiggy tools.`, "blocked");
  const url = `${swiggyBaseUrl()}/${server}`;
  const version = await ensureInitialized(url, token);
  return toolPayload(await request(url, token, "tools/call", { name: tool, arguments: args }, version));
}

/** The tools Swiggy offers this user (`tools/list`); used for live capability checks. */
export async function listTools(token: string, server: SwiggyServer = "food"): Promise<{ name: string; description?: string }[]> {
  const url = `${swiggyBaseUrl()}/${server}`;
  const version = await ensureInitialized(url, token);
  const result = await request(url, token, "tools/list", {}, version);
  const tools = isObj(result) && Array.isArray(result.tools) ? (result.tools as { name?: unknown; description?: unknown }[]) : [];
  return tools.filter((t) => typeof t?.name === "string").map((t) => ({ name: t.name as string, description: typeof t.description === "string" ? t.description : undefined }));
}
