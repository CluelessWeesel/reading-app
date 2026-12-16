"use client";

import { createBrowserClient } from "@supabase/ssr";

// Supabase client for Client Components (sign-in, password reset, sign-out).
// Session cookies it writes are the same ones proxy.ts and lib/auth.ts read.
export function createSupabaseBrowserClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
