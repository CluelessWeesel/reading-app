import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isShareableSection } from "@/lib/sharing";

// Switches one of the signed-in user's own sections on or off for other
// signed-in accounts.
export async function PUT(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const { section, visible } = (body ?? {}) as Record<string, unknown>;
  if (typeof section !== "string" || !isShareableSection(section) || typeof visible !== "boolean") {
    return NextResponse.json({ error: "Expected { section, visible }" }, { status: 400 });
  }

  await pool.query(
    `insert into profile_sharing (user_id, section, visible) values ($1, $2, $3)
     on conflict (user_id, section) do update set visible = excluded.visible, updated_at = now()`,
    [user.id, section, visible]
  );
  return NextResponse.json({ section, visible });
}
