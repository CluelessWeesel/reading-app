import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Reachable while signed out. /reset-password is deliberately NOT here: it
// needs the recovery session that /auth/confirm establishes from the emailed
// link.
const PUBLIC_PAGES = new Set(["/login", "/signup", "/forgot-password", "/request-access", "/privacy"]);
const PUBLIC_PREFIXES = ["/auth/", "/api/auth/"];
// Signed-in users have no reason to see these -- send them home instead.
const SIGNED_OUT_ONLY = new Set(["/login", "/signup", "/forgot-password", "/request-access"]);

function isPublic(pathname: string) {
  return PUBLIC_PAGES.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

// Refreshes the Supabase session on every request (the only reliable place
// to do it -- Server Components can't set cookies) and gates the site on it.
// This is the optimistic check; server code re-verifies the user itself via
// lib/auth.ts before touching anyone's data.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // Set on the request too, so anything rendering later in this same
        // request sees the refreshed session, not the expired one.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Must run before any early return, so an expired session gets refreshed
  // even on public pages.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;

  // A redirect is a new response, so carry over any refreshed session
  // cookies or the browser would keep the stale ones.
  function redirectTo(url: URL) {
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (signedIn) {
    if (SIGNED_OUT_ONLY.has(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return redirectTo(url);
    }
    return response;
  }

  if (isPublic(pathname)) {
    return response;
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
  return redirectTo(url);
}

export const config = {
  // Static assets (textures, deco art, covers) are public files -- skip the
  // auth round-trip for them.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)"],
};
