import { NextRequest, NextResponse } from "next/server";
import { safeNext } from "@/lib/safeNext";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Where Supabase sends the browser back after an emailed link (password
// reset) or, later, Google sign-in: trades the one-time ?code= for a session
// (setting the auth cookies), then continues to ?next=.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  const url = new URL("/login", origin);
  url.searchParams.set("error", "That link has expired or was already used. Try again.");
  return NextResponse.redirect(url);
}
