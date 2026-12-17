import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { HANDLE_PATTERN } from "@/lib/sharing";

// Updates the signed-in user's own profile: display name and/or handle.
// Email and password changes go through Supabase Auth directly from the
// browser (app/account), since they need its confirmation/session handling.
export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { display_name: displayName, handle } = body as Record<string, unknown>;

  if (displayName !== undefined) {
    if (typeof displayName !== "string" || !displayName.trim() || displayName.trim().length > 60) {
      return NextResponse.json({ error: "Enter a name (60 characters at most)." }, { status: 400 });
    }
    await pool.query(`update profiles set display_name = $1 where user_id = $2`, [displayName.trim(), user.id]);
  }

  if (handle !== undefined) {
    const value = typeof handle === "string" ? handle.trim().toLowerCase() : "";
    if (!HANDLE_PATTERN.test(value)) {
      return NextResponse.json(
        { error: "A handle is 1-30 lowercase letters, numbers or dashes, and can't start or end with a dash." },
        { status: 400 }
      );
    }
    try {
      await pool.query(`update profiles set handle = $1 where user_id = $2`, [value, user.id]);
    } catch (err) {
      if (err && typeof err === "object" && "code" in err && err.code === "23505") {
        return NextResponse.json({ error: "That handle is taken -- try another." }, { status: 409 });
      }
      throw err;
    }
  }

  return NextResponse.json({ ok: true });
}
