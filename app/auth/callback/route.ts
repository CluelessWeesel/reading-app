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

  // Open sign-up is off, so Google sign-in for an address with no account
  // comes back here with an error instead of a code -- say what to do
  // rather than blaming an "expired link".
  const description = searchParams.get("error_description") ?? "";
  const message = /signups? not allowed/i.test(description)
    ? "There's no account for that Google address yet. Create one with an invite code first (using the same email), then Google sign-in will work."
    : "That link has expired or was already used. Try again.";
  const url = new URL("/login", origin);
  url.searchParams.set("error", message);
  return NextResponse.redirect(url);
}
