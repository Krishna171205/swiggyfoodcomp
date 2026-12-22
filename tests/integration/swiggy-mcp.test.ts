import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { asUser } from "@/server/db";
import type { Actor } from "@/server/actor";
import {
  beginSwiggyConnect,
  completeSwiggyConnect,
  disconnectSwiggy,
  searchSwiggyRestaurants,
  swiggyActiveOrders,
  swiggyRestaurantMenu,
  swiggyStatus,
} from "@/server/integrations/swiggy";
import { actorByEmail, freshDb } from "../support/db";

/**
 * A local stand-in for Swiggy's documented endpoints (RFC 8414 metadata, DCR,
 * JSON token endpoint with PKCE and rotating refresh tokens, and the Food MCP
 * server speaking JSON-RPC in stateless JSON mode). No real Swiggy calls.
 */
class MockSwiggy {
  server!: Server;
  base = "";
  calls: { method: string; tool?: string; args?: Record<string, unknown>; token?: string }[] = [];
  registrations: Record<string, unknown>[] = [];
  logouts = 0;
  private codes = new Map<string, string>(); // code -> challenge
  private valid = new Set<string>();
  private refresh = new Map<string, number>(); // refresh token -> generation
  private gen = 0;
  failRefresh = false;

  async start() {
    this.server = createServer(async (req, res) => {
      const body = await readBody(req);
      const json = (status: number, data: unknown) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };
      const url = new URL(req.url ?? "/", this.base);
      if (url.pathname === "/.well-known/oauth-authorization-server") {
        return json(200, {
          issuer: `${this.base}/auth`,
          authorization_endpoint: `${this.base}/auth/authorize`,
          token_endpoint: `${this.base}/auth/token`,
          registration_endpoint: `${this.base}/auth/register`,
          scopes_supported: ["mcp:tools", "mcp:resources", "mcp:prompts"],
          code_challenge_methods_supported: ["S256"],
        });
      }
      if (url.pathname === "/auth/register") {
        this.registrations.push(body);
        return json(201, { client_id: "mock-client" });
      }
      if (url.pathname === "/auth/token") {
        if (body.grant_type === "authorization_code") {
          const challenge = this.codes.get(String(body.code));
          this.codes.delete(String(body.code));
          const ok = challenge && createHash("sha256").update(String(body.code_verifier)).digest("base64url") === challenge;
          if (!ok || body.client_id !== "mock-client") return json(400, { error: "invalid_grant" });
          return json(200, this.issue());
        }
        if (body.grant_type === "refresh_token") {
          if (this.failRefresh || !this.refresh.has(String(body.refresh_token))) return json(400, { error: "invalid_grant", error_description: "Refresh token expired" });
          this.refresh.delete(String(body.refresh_token)); // rotation: single use
          return json(200, this.issue());
        }
        return json(400, { error: "unsupported_grant_type" });
      }
      if (url.pathname === "/auth/logout") {
        this.logouts++;
        return json(200, { ok: true });
      }
      if (url.pathname === "/food") {
        const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
        if (!this.valid.has(token)) return json(401, { error: "invalid_token" });
        const method = String(body.method);
        const params = (body.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
        this.calls.push({ method, tool: params.name, args: params.arguments, token });
        if (method === "notifications/initialized") {
          res.writeHead(202);
          return res.end();
        }
        const reply = (result: unknown) => json(200, { jsonrpc: "2.0", id: body.id, result });
        if (method === "initialize") return reply({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "swiggy-food", version: "test" } });
        if (method === "tools/call" && params.name === "search_restaurants") {
          return reply({
            content: [{ type: "text", text: "Found 2 restaurants" }],
            structuredContent: {
              restaurants: [
                { id: "r1", name: "Paradise Biryani", cuisines: ["Biryani", "Hyderabadi"], avgRating: 4.4, totalRatings: "10K+", costForTwo: "₹500 for two", deliveryTimeMinutes: 32, deliveryTimeRange: "30-35 mins", distanceKm: 3.2, offer: "20% OFF", imageUrl: "https://media.example.com/r1.jpg", availabilityStatus: "OPEN" },
                { id: "r2", name: "Night Owl Rolls", cuisines: ["Rolls"], avgRating: "4.1", imageUrl: "not-a-url", availabilityStatus: "CLOSED", nextOpenTime: "7 PM" },
              ],
              dishes: [],
              hasMore: false,
              totalRestaurants: 2,
            },
          });
        }
        if (method === "tools/call" && params.name === "get_restaurant_menu") {
          return reply({
            structuredContent: {
              restaurant: { id: "r1", name: "Paradise Biryani", cuisines: ["Biryani"], avgRating: 4.4, costForTwoMessage: "₹500 for two", isOpen: true, slaString: "30-35 mins" },
              categories: [{ title: "Recommended", totalItems: 2, items: [{ id: "i1", name: "Chicken Biryani", price: 349, isVeg: false, isBestseller: true, inStock: 1 }] }],
              totalCategories: 1,
              page: 1,
              pageSize: 8,
              hasMore: false,
            },
          });
        }
        if (method === "tools/call" && params.name === "track_food_order") {
          return reply({ structuredContent: { orders: [{ orderId: "SW123", title: "Order on the way", subtitle: "Paradise Biryani", etaText: "12 mins", orderStatus: "ON_THE_WAY", progressPercentage: "70" }] } });
        }
        return json(200, { jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "Method not found" } });
      }
      json(404, { error: "not_found" });
    });
    await new Promise<void>((r) => this.server.listen(0, "127.0.0.1", r));
    this.base = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  /** Simulates the user signing in on Swiggy's page: binds a code to the PKCE challenge. */
  authorize(authUrl: string) {
    const u = new URL(authUrl);
    const code = `code-${Math.random().toString(36).slice(2)}`;
    this.codes.set(code, u.searchParams.get("code_challenge") ?? "");
    return { code, state: u.searchParams.get("state") ?? "", params: u.searchParams };
  }

  expireAll() {
    this.valid.clear();
  }

  private issue() {
    this.gen++;
    const access = `at-${this.gen}`;
    const refresh = `rt-${this.gen}`;
    this.valid.add(access);
    this.refresh.set(refresh, this.gen);
    return { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 432000, scope: "mcp:tools mcp:resources mcp:prompts" };
  }

  stop() {
    return new Promise<void>((r) => this.server.close(() => r()));
  }
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

let db: Db;
let student: Actor;
let other: Actor;
const mock = new MockSwiggy();

async function connect(actor: Actor) {
  const { url, cookie } = await beginSwiggyConnect(actor.id, "http://localhost:3000", "/swiggy");
  const { code, state, params } = mock.authorize(url);
  return { cookie, code, state, params, result: await completeSwiggyConnect({ actor, sealed: cookie, code, state, error: null }) };
}

beforeAll(async () => {
  await mock.start();
  process.env.SWIGGY_MCP_BASE_URL = mock.base;
  process.env.SESSION_SECRET ??= "integration-test-secret-0123456789-abcdef";
  db = await freshDb();
  student = await actorByEmail(db, "student@grabbit.demo");
  other = await actorByEmail(db, "priya@grabbit.demo").catch(async () => {
    const r = await db.one<{ email: string }>(`select email from profiles where role = 'student' and email <> 'student@grabbit.demo' limit 1`);
    return actorByEmail(db, r!.email);
  });
});

afterAll(async () => {
  delete process.env.SWIGGY_MCP_BASE_URL;
  await mock.stop();
});

describe("Swiggy MCP integration (against a local mock of the documented API)", () => {
  it("registers once, signs in with PKCE and stores only encrypted tokens", async () => {
    const { params, result } = await connect(student);
    expect(result).toEqual({ ok: true, back: "/swiggy" });
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(params.get("client_id")).toBe("mock-client");
    expect(params.get("redirect_uri")).toBe("http://localhost:3000/api/integrations/swiggy/callback");
    expect(params.get("scope")).toBe("mcp:tools");
    expect(mock.registrations).toHaveLength(1);
    expect(mock.registrations[0]).toMatchObject({ token_endpoint_auth_method: "none", redirect_uris: ["http://localhost:3000/api/integrations/swiggy/callback"] });

    const row = await db.one<{ access_token_enc: string; refresh_token_enc: string }>(`select access_token_enc, refresh_token_enc from swiggy_connections where user_id = $1`, [student.id]);
    expect(row!.access_token_enc).not.toContain("at-");
    expect(row!.refresh_token_enc).not.toContain("rt-");
    const auditRow = await db.one<{ n: number; leaked: number }>(
      `select count(*)::int as n, count(*) filter (where coalesce(metadata::text, '') like '%at-%')::int as leaked from audit_logs where action = 'swiggy.connected' and entity_id = $1`,
      [student.id],
    );
    expect(auditRow).toEqual({ n: 1, leaked: 0 });
    expect((await swiggyStatus(student.id)).connected).toBe(true);
  });

  it("keeps tokens out of reach of client roles (RLS + no grants)", async () => {
    await expect(asUser(db, student.id, (q) => q.query(`select * from swiggy_connections`))).rejects.toThrow();
  });

  it("calls read-only tools with the campus pin and maps Swiggy's fields", async () => {
    const res = await searchSwiggyRestaurants(student.id, "DTU", "biryani");
    expect(res.restaurants.map((r) => r.name)).toEqual(["Paradise Biryani", "Night Owl Rolls"]);
    expect(res.restaurants[0]).toMatchObject({ rating: 4.4, etaRange: "30-35 mins", imageUrl: "https://media.example.com/r1.jpg", status: "OPEN" });
    expect(res.restaurants[1]).toMatchObject({ rating: 4.1, imageUrl: null, status: "CLOSED", nextOpenTime: "7 PM" });
    const call = mock.calls.find((c) => c.tool === "search_restaurants")!;
    expect(call.args).toMatchObject({ query: "biryani", latitude: 28.7499, longitude: 77.117 });
    expect(mock.calls[0].method).toBe("initialize");

    const menu = await swiggyRestaurantMenu(student.id, "DTU", "r1");
    expect(menu.restaurant.name).toBe("Paradise Biryani");
    expect(menu.categories[0].items[0]).toMatchObject({ name: "Chicken Biryani", price: 349, isVeg: false, bestseller: true, inStock: true });

    const orders = await swiggyActiveOrders(student.id);
    expect(orders[0]).toMatchObject({ orderId: "SW123", progress: 70, trackUrl: "https://www.swiggy.com/track-order/SW123" });
    expect(mock.calls.some((c) => c.tool === "place_food_order" || c.tool === "update_food_cart")).toBe(false);
  });

  it("refreshes an expired token once and saves the rotated refresh token", async () => {
    mock.expireAll();
    const orders = await swiggyActiveOrders(student.id);
    expect(orders).toHaveLength(1);
    expect(mock.calls.at(-1)!.token).not.toBe("at-1");
    // The new refresh token was persisted: a second expiry also recovers.
    mock.expireAll();
    expect(await swiggyActiveOrders(student.id)).toHaveLength(1);
  });

  it("rejects a mismatched state or a different student", async () => {
    const { url, cookie } = await beginSwiggyConnect(other.id, "http://localhost:3000", "/profile");
    const { code } = mock.authorize(url);
    expect(await completeSwiggyConnect({ actor: other, sealed: cookie, code, state: "forged", error: null })).toMatchObject({ ok: false, reason: "state", back: "/profile" });
    expect(await completeSwiggyConnect({ actor: student, sealed: cookie, code, state: "x", error: null })).toMatchObject({ ok: false, reason: "session" });
    expect(await completeSwiggyConnect({ actor: other, sealed: cookie, code: null, state: null, error: "access_denied" })).toMatchObject({ ok: false, reason: "denied" });
    expect(await completeSwiggyConnect({ actor: other, sealed: "garbage", code, state: "x", error: null })).toMatchObject({ ok: false, reason: "expired" });
    expect((await swiggyStatus(other.id)).connected).toBe(false);
  });

  it("drops the connection when Swiggy refuses the refresh token", async () => {
    mock.expireAll();
    mock.failRefresh = true;
    await expect(swiggyActiveOrders(student.id)).rejects.toMatchObject({ kind: "reauth" });
    expect((await swiggyStatus(student.id)).connected).toBe(false);
    mock.failRefresh = false;
  });

  it("disconnect deletes the tokens and ends the Swiggy session", async () => {
    await connect(student);
    expect(mock.registrations).toHaveLength(1); // the registered client is reused
    const before = mock.logouts;
    await disconnectSwiggy(student);
    expect(mock.logouts).toBe(before + 1);
    expect((await swiggyStatus(student.id)).connected).toBe(false);
    await expect(searchSwiggyRestaurants(student.id, "DTU", "pizza")).rejects.toMatchObject({ kind: "reauth" });
  });
});
