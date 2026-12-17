import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// Updates the signed-in user's own profile. Email and password changes go
// through Supabase Auth directly from the browser (app/account), since they
// need its confirmation/session handling.
export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const displayName = body && typeof body === "object" ? (body as Record<string, unknown>).display_name : undefined;
  if (typeof displayName !== "string" || !displayName.trim() || displayName.trim().length > 60) {
    return NextResponse.json({ error: "Enter a name (60 characters at most)." }, { status: 400 });
  }

  await pool.query(`update profiles set display_name = $1 where user_id = $2`, [displayName.trim(), user.id]);
  return NextResponse.json({ display_name: displayName.trim() });
}
