import "server-only";

/**
 * Swiggy MCP settings. Every value is optional: with none set the
 * integration is on and points at Swiggy's production MCP, and each student
 * links their own Swiggy account. SWIGGY_MCP=off removes every Swiggy surface.
 */

/** Production: https://mcp.swiggy.com. Staging (seeded data, no real orders): https://mcp-staging.swiggy.com */
export function swiggyBaseUrl(): string {
  return (process.env.SWIGGY_MCP_BASE_URL || "https://mcp.swiggy.com").replace(/\/+$/, "");
}

export function swiggyEnabled(): boolean {
  return (process.env.SWIGGY_MCP ?? "on").trim().toLowerCase() !== "off";
}

/**
 * Must exactly match a redirect URI Swiggy accepts. http://localhost works for
 * local development; deployments need theirs allowlisted by Swiggy (Builders
 * Club application), then set here or derived from the request origin.
 */
export function swiggyRedirectUri(origin: string): string {
  return process.env.SWIGGY_MCP_REDIRECT_URI || `${origin}/api/integrations/swiggy/callback`;
}

/** A client id Swiggy issued to you directly. Without it the app registers itself (RFC 7591). */
export function swiggyStaticClient(): { clientId: string; clientSecret?: string } | null {
  const clientId = process.env.SWIGGY_MCP_CLIENT_ID?.trim();
  if (!clientId) return null;
  return { clientId, clientSecret: process.env.SWIGGY_MCP_CLIENT_SECRET?.trim() || undefined };
}

/** Campus pins for location-based search (Swiggy's search tools accept latitude/longitude). */
const CAMPUS_PINS: Record<string, { lat: number; lng: number }> = {
  DTU: { lat: 28.7499, lng: 77.117 }, // Delhi Technological University, Bawana Road, Delhi
};

export function campusPin(code: string | null | undefined): { lat: number; lng: number } {
  const lat = Number(process.env.SWIGGY_SEARCH_LAT);
  const lng = Number(process.env.SWIGGY_SEARCH_LNG);
  if (process.env.SWIGGY_SEARCH_LAT && process.env.SWIGGY_SEARCH_LNG && Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return CAMPUS_PINS[code ?? ""] ?? CAMPUS_PINS.DTU;
}

/**
 * Swiggy's docs type menu prices as numbers without naming the unit. They are
 * shown as rupees; if a live response turns out to be in paise, set
 * SWIGGY_PRICE_DIVISOR=100. This is the only place the assumption lives.
 */
export function swiggyPriceDivisor(): number {
  const d = Number(process.env.SWIGGY_PRICE_DIVISOR);
  return Number.isFinite(d) && d > 0 ? d : 1;
}
