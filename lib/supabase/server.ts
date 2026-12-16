import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Supabase client bound to the current request's auth cookies, for Server
// Components, Route Handlers and Server Actions. Only used for Supabase Auth
// -- app data still goes through the direct pg pool in lib/db.ts.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // Server Components can't set cookies -- that throws here and is
        // safe to ignore, because proxy.ts refreshes the session on every
        // request anyway. Route Handlers and Server Actions can, so sign-in
        // and sign-out writes land.
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {}
      },
    },
  });
}
