import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { pkcePair, seal, unseal } from "@/server/integrations/swiggy/crypto";
import { callTool, READ_ONLY_TOOLS, SwiggyError, toolPayload } from "@/server/integrations/swiggy/mcp";

process.env.SESSION_SECRET ??= "unit-test-secret-unit-test-secret-0123456789";

describe("Swiggy token sealing", () => {
  it("round-trips and never stores the plaintext", () => {
    const sealed = seal("access-token-123");
    expect(sealed).not.toContain("access-token-123");
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(unseal(sealed)).toBe("access-token-123");
  });

  it("rejects tampered values", () => {
    const parts = seal("secret").split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => unseal(parts.join("."))).toThrow();
  });
});

describe("PKCE", () => {
  it("uses S256 of the verifier", () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
  });
});

describe("Swiggy tool results", () => {
  it("reads structuredContent first", () => {
    expect(toolPayload({ structuredContent: { restaurants: [{ id: "1" }] }, content: [{ type: "text", text: "Found 1" }] })).toEqual({ restaurants: [{ id: "1" }] });
  });

  it("falls back to a JSON text block and unwraps `data`", () => {
    expect(toolPayload({ content: [{ type: "text", text: JSON.stringify({ data: { addresses: [] } }) }] })).toMatchObject({ addresses: [] });
  });

  it("treats isError and success:false as failures", () => {
    expect(() => toolPayload({ isError: true, content: [{ type: "text", text: "Restaurant closed" }] })).toThrow(/Restaurant closed/);
    expect(() => toolPayload({ structuredContent: { success: false, error: { message: "Bad address" } } })).toThrow(/Bad address/);
  });
});

describe("read-only guard", () => {
  it("allows only read-only tools", () => {
    for (const t of ["place_food_order", "update_food_cart", "flush_food_cart", "apply_food_coupon", "confirm_order", "check_payment_status", "create_address", "delete_address"]) {
      expect(READ_ONLY_TOOLS.has(t)).toBe(false);
    }
    expect(READ_ONLY_TOOLS.has("search_restaurants")).toBe(true);
  });

  it("refuses order and cart tools before any network call", async () => {
    await expect(callTool("token", "place_food_order", { addressId: "x" })).rejects.toMatchObject({ kind: "blocked" });
    await expect(callTool("token", "update_food_cart", {})).rejects.toBeInstanceOf(SwiggyError);
  });
});
