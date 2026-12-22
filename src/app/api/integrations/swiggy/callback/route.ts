import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/server/auth/session";
import { completeSwiggyConnect, SWIGGY_COOKIE_PATH, SWIGGY_OAUTH_COOKIE } from "@/server/integrations/swiggy";

/** Swiggy redirects here after sign-in. State, PKCE verifier and user are checked before any token is stored. */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const result = await completeSwiggyConnect({
    actor: await getActor(),
    sealed: request.cookies.get(SWIGGY_OAUTH_COOKIE)?.value,
    code: p.get("code"),
    state: p.get("state"),
    error: p.get("error"),
  });
  const target = new URL(result.back, request.nextUrl.origin);
  target.searchParams.set("swiggy", result.ok ? "connected" : "error");
  if (!result.ok) target.searchParams.set("reason", result.reason);
  const res = NextResponse.redirect(target);
  res.cookies.set(SWIGGY_OAUTH_COOKIE, "", { path: SWIGGY_COOKIE_PATH, maxAge: 0 });
  return res;
}
