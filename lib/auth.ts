import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { pool } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string | null; displayName: string; handle: string | null; isAdmin: boolean };

// The signed-in user, or null. getClaims() verifies the JWT's signature
// rather than trusting the cookie's contents (getSession() alone does not),
// so this is safe to base access decisions on. Cached per request, so
// several components asking in one render cost one check.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { rows } = await pool.query<{ display_name: string; handle: string; is_admin: boolean }>(
    `select display_name, handle, is_admin from profiles where user_id = $1`,
    [claims.sub]
  );
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    // A signed-in user with no profile row shouldn't exist (signup creates
    // both together), but don't crash every page if one ever does.
    displayName: rows[0]?.display_name ?? (typeof claims.email === "string" ? claims.email : "Reader"),
    handle: rows[0]?.handle ?? null,
    isAdmin: rows[0]?.is_admin ?? false,
  };
});

// For admin-only Route Handlers: the admin user, or a ready-made error
// response to return as-is (401 signed out, 403 signed in but not admin).
export async function requireAdmin(): Promise<{ user: CurrentUser; error: null } | { user: null; error: Response }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (!user.isAdmin) return { user: null, error: Response.json({ error: "Admins only" }, { status: 403 }) };
  return { user, error: null };
}

// For Route Handlers: the signed-in user, or a ready-made 401 to return
// as-is. Every query on personal data takes its user id from here -- never
// from the request body or URL.
export async function requireUser(): Promise<{ user: CurrentUser; error: null } | { user: null; error: Response }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: Response.json({ error: "Not signed in" }, { status: 401 }) };
  return { user, error: null };
}

// For Server Components: the signed-in user's id, or a redirect to /login.
// proxy.ts already bounces signed-out page requests, so this is the
// belt-and-braces check right where the data is read.
export async function requireUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user.id;
}
