import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/server/auth/session";
import { beginSwiggyConnect, safeBack, SWIGGY_COOKIE_PATH, SWIGGY_OAUTH_COOKIE } from "@/server/integrations/swiggy";

/** Starts "Connect Swiggy": registers this app with Swiggy if needed, then redirects to Swiggy's own sign-in page. */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const back = safeBack(request.nextUrl.searchParams.get("next"));
  const actor = await getActor();
  if (!actor) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(back)}`, origin));
  if (actor.role !== "student") return NextResponse.redirect(new URL("/?denied=1", origin));
  try {
    const { url, cookie } = await beginSwiggyConnect(actor.id, origin, back);
    const res = NextResponse.redirect(url);
    res.cookies.set(SWIGGY_OAUTH_COOKIE, cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && !process.env.ALLOW_INSECURE_COOKIES,
      path: SWIGGY_COOKIE_PATH,
      maxAge: 600,
    });
    return res;
  } catch (e) {
    console.error("[grabbit] swiggy connect start failed:", e instanceof Error ? e.message : "unknown error");
    return NextResponse.redirect(new URL(`${back}?swiggy=error&reason=unavailable`, origin));
  }
}
