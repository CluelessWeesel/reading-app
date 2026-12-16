import "server-only";
import { cache } from "react";
import { pool } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string | null; displayName: string; isAdmin: boolean };

// The signed-in user, or null. getClaims() verifies the JWT's signature
// rather than trusting the cookie's contents (getSession() alone does not),
// so this is safe to base access decisions on. Cached per request, so
// several components asking in one render cost one check.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { rows } = await pool.query<{ display_name: string; is_admin: boolean }>(
    `select display_name, is_admin from profiles where user_id = $1`,
    [claims.sub]
  );
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    // A signed-in user with no profile row shouldn't exist (signup creates
    // both together), but don't crash every page if one ever does.
    displayName: rows[0]?.display_name ?? (typeof claims.email === "string" ? claims.email : "Reader"),
    isAdmin: rows[0]?.is_admin ?? false,
  };
});
