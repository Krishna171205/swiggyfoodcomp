import "server-only";
import type { Queryable } from "../../db";
import { getDb } from "../../db";
import type { Actor } from "../../actor";
import { audit } from "../../services/platform";
import { listOutlets, getOutletDetail } from "../../services/catalog";
import { campusPin, swiggyBaseUrl, swiggyEnabled, swiggyPriceDivisor, swiggyRedirectUri, swiggyStaticClient } from "./config";
import { pkcePair, randomState, seal, unseal } from "./crypto";
import { callTool, SwiggyError } from "./mcp";
import { authServerMetadata, authorizeUrl, exchangeCode, logout, refreshTokens, registerClient, swiggyReachable, type AuthServerMetadata } from "./oauth";
import { connectedCount, connectionSince, deleteConnection, getClient, getConnection, saveClient, saveConnection, type Connection, type StoredClient } from "./store";

/**
 * Swiggy integration boundary.
 *
 * STATUS: CONNECTED (read-only, per student). Grabbit talks to Swiggy's
 * official MCP server (https://mcp.swiggy.com/food, Streamable HTTP,
 * OAuth 2.1 + PKCE). Each student links their own Swiggy account; Grabbit
 * then calls only the read-only tools in READ_ONLY_TOOLS (./mcp.ts):
 *   search_restaurants   → "Beyond campus" discovery and search results
 *   get_restaurant_menu  → read-only Swiggy menus
 *   track_food_order     → the student's active Swiggy orders
 * Tool names and fields come from Swiggy's published tool reference
 * (mcp.swiggy.com/builders/docs/reference/food). Cart, order, payment and
 * address tools are refused in code: nothing here is a Swiggy transaction.
 *
 * Campus outlets are Grabbit's own (fictional demo) outlets and still come
 * from the app's database through CatalogSource below.
 */
export { swiggyEnabled } from "./config";
export { SwiggyError } from "./mcp";

export interface CatalogSource {
  id: string;
  label: string;
  connected: boolean;
  note: string;
  listOutlets(q: Queryable, campusId: string): ReturnType<typeof listOutlets>;
  getOutlet(q: Queryable, slug: string): ReturnType<typeof getOutletDetail>;
}

const demoSource: CatalogSource = {
  id: "grabbit-demo",
  label: "Grabbit Campus database (seeded demo data)",
  connected: true,
  note: "Campus outlets, menus and trends are fictional demo data plus orders placed in this app.",
  listOutlets: (q, campusId) => listOutlets(q, campusId),
  getOutlet: (q, slug) => getOutletDetail(q, slug),
};

export function catalogSource(): CatalogSource {
  return demoSource;
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------
export interface IntegrationStatus {
  name: string;
  connected: boolean;
  detail: string;
}

export async function swiggyIntegrationStatus(opts: { live?: boolean; counts?: boolean } = {}): Promise<IntegrationStatus> {
  const name = "Swiggy MCP";
  if (!swiggyEnabled()) return { name, connected: false, detail: "Switched off on this server (SWIGGY_MCP=off). Every screen uses Grabbit's own demo data." };
  const [students, reach] = await Promise.all([opts.counts ? getDb().then(connectedCount) : Promise.resolve(null), opts.live ? swiggyReachable() : Promise.resolve(null)]);
  const parts = [
    `Read-only link to Swiggy's official MCP (${swiggyBaseUrl()}/food). Students connect their own Swiggy account (OAuth 2.1 + PKCE) to see restaurants and menus near campus and track their active Swiggy orders. Grabbit never edits a Swiggy cart, places an order or takes a payment.`,
    students === null ? null : `${students} student${students === 1 ? "" : "s"} connected.`,
    reach ? reach.detail : null,
  ];
  return { name, connected: reach ? reach.ok : true, detail: parts.filter(Boolean).join(" ") };
}

export interface SwiggyStatus {
  enabled: boolean;
  connected: boolean;
  connectedAt: Date | null;
}

export async function swiggyStatus(userId: string | null): Promise<SwiggyStatus> {
  if (!swiggyEnabled() || !userId) return { enabled: swiggyEnabled(), connected: false, connectedAt: null };
  const since = await connectionSince(await getDb(), userId);
  return { enabled: true, connected: Boolean(since), connectedAt: since };
}

// ---------------------------------------------------------------------------
// Connect / disconnect
// ---------------------------------------------------------------------------
export const SWIGGY_OAUTH_COOKIE = "gc_swiggy_oauth";
export const SWIGGY_COOKIE_PATH = "/api/integrations/swiggy";
const BACK_PATHS = ["/profile", "/swiggy", "/orders", "/search"];
export const safeBack = (p: string | null | undefined) => (p && BACK_PATHS.includes(p) ? p : "/swiggy");

interface Pending {
  s: string; // state
  v: string; // PKCE verifier
  u: string; // student id
  c: string; // client id
  r: string; // redirect uri
  i: string; // issuer
  b: string; // where to return
  t: number; // created
}

async function clientFor(q: Queryable, meta: AuthServerMetadata, redirectUri: string): Promise<StoredClient> {
  const fixed = swiggyStaticClient();
  if (fixed) return fixed;
  const known = await getClient(q, meta.issuer, redirectUri);
  if (known) return known;
  const fresh = await registerClient(meta, redirectUri);
  await saveClient(q, meta.issuer, redirectUri, fresh);
  return fresh;
}

/** Start Swiggy sign-in: returns Swiggy's authorize URL and the sealed state cookie to set. */
export async function beginSwiggyConnect(userId: string, origin: string, back: string): Promise<{ url: string; cookie: string }> {
  if (!swiggyEnabled()) throw new SwiggyError("Swiggy MCP is switched off on this server.", "blocked");
  const db = await getDb();
  const meta = await authServerMetadata();
  const redirectUri = swiggyRedirectUri(origin);
  const client = await clientFor(db, meta, redirectUri);
  const { verifier, challenge } = pkcePair();
  const pending: Pending = { s: randomState(), v: verifier, u: userId, c: client.clientId, r: redirectUri, i: meta.issuer, b: safeBack(back), t: Date.now() };
  return { url: authorizeUrl(meta, { clientId: client.clientId, redirectUri, challenge, state: pending.s }), cookie: seal(JSON.stringify(pending)) };
}

export type ConnectFailure = "expired" | "session" | "denied" | "swiggy" | "state" | "exchange" | "unavailable";

/** Finish Swiggy sign-in on the callback: verify state and user, exchange the code, store sealed tokens. */
export async function completeSwiggyConnect(p: {
  actor: Actor | null;
  sealed: string | undefined;
  code: string | null;
  state: string | null;
  error: string | null;
}): Promise<{ ok: true; back: string } | { ok: false; back: string; reason: ConnectFailure }> {
  let pending: Pending;
  try {
    pending = JSON.parse(unseal(p.sealed ?? "")) as Pending;
  } catch {
    return { ok: false, back: "/profile", reason: "expired" };
  }
  const back = safeBack(pending.b);
  const fail = (reason: ConnectFailure) => ({ ok: false as const, back, reason });
  if (Date.now() - pending.t > 10 * 60_000) return fail("expired");
  if (!p.actor || p.actor.role !== "student" || p.actor.id !== pending.u) return fail("session");
  if (p.error) return fail(p.error === "access_denied" ? "denied" : "swiggy");
  if (!p.code || !p.state || p.state !== pending.s) return fail("state");
  try {
    const db = await getDb();
    const meta = await authServerMetadata();
    if (meta.issuer !== pending.i) return fail("state");
    const fixed = swiggyStaticClient();
    const secret = fixed?.clientId === pending.c ? fixed.clientSecret : (await getClient(db, meta.issuer, pending.r))?.clientSecret;
    const tokens = await exchangeCode(meta, { code: p.code, verifier: pending.v, redirectUri: pending.r, clientId: pending.c, clientSecret: secret });
    await saveConnection(db, p.actor.id, { issuer: meta.issuer, clientId: pending.c, redirectUri: pending.r, ...tokens });
    await audit(db, p.actor, "swiggy.connected", "swiggy_connection", p.actor.id, { metadata: { scope: tokens.scope } });
    return { ok: true, back };
  } catch (e) {
    console.error("[grabbit] swiggy connect failed:", e instanceof Error ? e.message : "unknown error");
    return fail(e instanceof SwiggyError && e.kind === "unavailable" ? "unavailable" : "exchange");
  }
}

export async function disconnectSwiggy(actor: Actor): Promise<void> {
  const db = await getDb();
  const conn = await getConnection(db, actor.id);
  await deleteConnection(db, actor.id);
  for (const k of [...cache.keys()]) if (k.startsWith(`${actor.id}|`)) cache.delete(k);
  if (conn) {
    await logout(conn.accessToken);
    await audit(db, actor, "swiggy.disconnected", "swiggy_connection", actor.id);
  }
}

// ---------------------------------------------------------------------------
// Calling Swiggy as one student
// ---------------------------------------------------------------------------
const refreshing = new Map<string, Promise<string>>();

/** One refresh per student at a time: Swiggy rotates refresh tokens, so parallel refreshes would race. */
async function refreshFor(q: Queryable, userId: string, conn: Connection): Promise<string> {
  const running = refreshing.get(userId);
  if (running) return running;
  const job = (async () => {
    if (!conn.refreshToken) throw new SwiggyError("Swiggy needs you to sign in again.", "reauth");
    const meta = await authServerMetadata();
    const fixed = swiggyStaticClient();
    const secret = fixed?.clientId === conn.clientId ? fixed.clientSecret : (await getClient(q, conn.issuer, conn.redirectUri))?.clientSecret;
    const t = await refreshTokens(meta, { refreshToken: conn.refreshToken, clientId: conn.clientId, clientSecret: secret });
    await saveConnection(q, userId, { ...conn, ...t, refreshToken: t.refreshToken ?? conn.refreshToken });
    return t.accessToken;
  })();
  refreshing.set(userId, job);
  try {
    return await job;
  } finally {
    refreshing.delete(userId);
  }
}

async function asStudent<T>(userId: string, fn: (token: string) => Promise<T>): Promise<T> {
  if (!swiggyEnabled()) throw new SwiggyError("Swiggy MCP is switched off on this server.", "blocked");
  const db = await getDb();
  const conn = await getConnection(db, userId);
  if (!conn) throw new SwiggyError("Connect your Swiggy account first.", "reauth");
  const dropOnReauth = async (e: unknown): Promise<never> => {
    if (e instanceof SwiggyError && e.kind === "reauth") await deleteConnection(db, userId);
    throw e;
  };
  let token = conn.accessToken;
  if (conn.expiresAt && conn.expiresAt.getTime() - Date.now() < 60_000) token = await refreshFor(db, userId, conn).catch(dropOnReauth);
  try {
    return await fn(token);
  } catch (e) {
    if (!(e instanceof SwiggyError) || e.kind !== "auth") return dropOnReauth(e);
    token = await refreshFor(db, userId, conn).catch(dropOnReauth);
    return fn(token).catch(dropOnReauth);
  }
}

// Short per-student memory cache (Swiggy suggests caching low-churn data). Never persisted.
const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  if (cache.size > 300) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}

// ---------------------------------------------------------------------------
// Read-only tools, mapped to app types. Field names follow Swiggy's reference.
// ---------------------------------------------------------------------------
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(x) ? x : null;
};
const b = (v: unknown) => (typeof v === "boolean" ? v : typeof v === "number" ? v > 0 : null);
const objs = (v: unknown) => (Array.isArray(v) ? v.filter(isObj) : []);
const https = (v: unknown) => {
  const u = s(v);
  return u && /^https:\/\//i.test(u) ? u : null;
};
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
const price = (v: unknown) => {
  const x = n(v);
  return x === null ? null : Math.round((x / swiggyPriceDivisor()) * 100) / 100;
};
const keep = <T,>(x: T | null): x is T => x !== null;

export interface SwiggyRestaurant {
  id: string;
  name: string;
  cuisines: string[];
  rating: number | null;
  ratingCount: string | null;
  costForTwo: string | null;
  area: string | null;
  distanceKm: number | null;
  etaMinutes: number | null;
  etaRange: string | null;
  veg: boolean;
  offer: string | null;
  imageUrl: string | null;
  status: "OPEN" | "CLOSED" | "UNAVAILABLE" | null;
  nextOpenTime: string | null;
}

export interface SwiggyDish {
  id: string | null;
  name: string;
  price: number | null;
  isVeg: boolean | null;
  description: string | null;
  imageUrl: string | null;
  restaurantId: string | null;
  restaurantName: string | null;
  inStock: boolean | null;
  bestseller: boolean;
}

export interface SwiggyMenu {
  restaurant: { id: string; name: string; area: string | null; cuisines: string[]; rating: number | null; ratingText: string | null; costForTwo: string | null; isOpen: boolean | null; eta: string | null; imageUrl: string | null };
  categories: { title: string; totalItems: number | null; hasMore: boolean; items: SwiggyDish[] }[];
  page: number;
  hasMore: boolean;
}

export interface SwiggyTrackedOrder {
  orderId: string;
  title: string;
  subtitle: string | null;
  eta: string | null;
  status: string | null;
  progress: number | null;
  trackUrl: string;
}

function toRestaurant(r: Obj): SwiggyRestaurant | null {
  const id = s(r.id);
  const name = s(r.name);
  if (!id || !name) return null;
  const status = s(r.availabilityStatus)?.toUpperCase();
  return {
    id,
    name,
    cuisines: strings(r.cuisines),
    rating: n(r.avgRating),
    ratingCount: s(r.totalRatings),
    costForTwo: typeof r.costForTwo === "number" ? `₹${Math.round(r.costForTwo / swiggyPriceDivisor())} for two` : s(r.costForTwo),
    area: s(r.areaName),
    distanceKm: n(r.distanceKm),
    etaMinutes: n(r.deliveryTimeMinutes),
    etaRange: s(r.deliveryTimeRange),
    veg: r.veg === true,
    offer: s(r.offer),
    imageUrl: https(r.imageUrl),
    status: status === "OPEN" || status === "CLOSED" || status === "UNAVAILABLE" ? status : null,
    nextOpenTime: s(r.nextOpenTime),
  };
}

function toDish(d: Obj): SwiggyDish | null {
  const name = s(d.name);
  if (!name) return null;
  return {
    id: s(d.id) ?? s(d.menu_item_id),
    name,
    price: price(d.price),
    isVeg: b(d.isVeg),
    description: s(d.description),
    imageUrl: https(d.imageUrl),
    restaurantId: s(d.restaurantId) ?? s(d.restaurant_id),
    restaurantName: s(d.restaurantName) ?? s(d.restaurant_name),
    inStock: b(d.inStock),
    bestseller: d.isBestseller === true,
  };
}

/** search_restaurants near the campus pin (latitude/longitude, so no saved address is needed). */
export function searchSwiggyRestaurants(userId: string, campusCode: string | null, query: string, offset = 0) {
  const q = query.trim().slice(0, 80);
  if (!q) return Promise.resolve({ restaurants: [] as SwiggyRestaurant[], dishes: [] as SwiggyDish[], hasMore: false, total: 0 });
  const pin = campusPin(campusCode);
  return cached(`${userId}|r|${q.toLowerCase()}|${offset}|${pin.lat},${pin.lng}`, 2 * 60_000, () =>
    asStudent(userId, async (token) => {
      const d = await callTool(token, "search_restaurants", { query: q, latitude: pin.lat, longitude: pin.lng, offset });
      return {
        restaurants: objs(d.restaurants).map(toRestaurant).filter(keep),
        dishes: objs(d.dishes).map(toDish).filter(keep),
        hasMore: d.hasMore === true,
        total: n(d.totalRestaurants) ?? 0,
      };
    }),
  );
}

/** get_restaurant_menu, one page of categories (Swiggy caps pageSize at 8). */
export function swiggyRestaurantMenu(userId: string, campusCode: string | null, restaurantId: string, page = 1): Promise<SwiggyMenu> {
  const pin = campusPin(campusCode);
  return cached(`${userId}|m|${restaurantId}|${page}`, 5 * 60_000, () =>
    asStudent(userId, async (token) => {
      const d = await callTool(token, "get_restaurant_menu", { restaurantId, latitude: pin.lat, longitude: pin.lng, page, pageSize: 8 });
      const r = isObj(d.restaurant) ? d.restaurant : {};
      const categories: SwiggyMenu["categories"] = [];
      for (const c of objs(d.categories)) {
        const title = s(c.title) ?? "Menu";
        const subs = objs(c.subcategories);
        const groups: Obj[] = subs.length ? subs.map((sc) => ({ ...sc, title: s(sc.title) ? `${title} · ${s(sc.title)}` : title })) : [c];
        for (const g of groups) categories.push({ title: s(g.title) ?? title, totalItems: n(g.totalItems), hasMore: g.hasMoreItems === true, items: objs(g.items).map(toDish).filter(keep) });
      }
      const deliveryTime = n(r.deliveryTime);
      return {
        restaurant: {
          id: s(r.id) ?? restaurantId,
          name: s(r.name) ?? "Swiggy restaurant",
          area: s(r.areaName),
          cuisines: strings(r.cuisines),
          rating: n(r.avgRating),
          ratingText: s(r.totalRatingsString),
          costForTwo: s(r.costForTwoMessage),
          isOpen: b(r.isOpen),
          eta: s(r.slaString) ?? (deliveryTime ? `${deliveryTime} mins` : null),
          imageUrl: https(r.imageUrl),
        },
        categories,
        page,
        hasMore: d.hasMore === true,
      };
    }),
  );
}

/** track_food_order without an orderId returns every active Swiggy order. Not cached: it's live status. */
export function swiggyActiveOrders(userId: string): Promise<SwiggyTrackedOrder[]> {
  return asStudent(userId, async (token) => {
    const d = await callTool(token, "track_food_order", {});
    return objs(d.orders)
      .map((o): SwiggyTrackedOrder | null => {
        const orderId = s(o.orderId);
        if (!orderId) return null;
        return {
          orderId,
          title: s(o.title) ?? "Swiggy order",
          subtitle: s(o.subtitle),
          eta: s(o.etaText),
          status: s(o.orderStatus),
          progress: n(o.progressPercentage),
          // URL pattern documented in Swiggy's track_food_order reference.
          trackUrl: `https://www.swiggy.com/track-order/${encodeURIComponent(orderId)}`,
        };
      })
      .filter(keep);
  });
}

/** User-facing text for an error, without internals. */
export function swiggyErrorMessage(e: unknown): { message: string; reconnect: boolean } {
  if (e instanceof SwiggyError) return { message: e.message, reconnect: e.kind === "reauth" || e.kind === "auth" };
  return { message: "Swiggy couldn't be reached just now.", reconnect: false };
}
