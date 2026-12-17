import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// Flips tier_fill_completed once the opening ceremony has placed every
// eligible book -- from this point on, /api/tier-board/place starts
// writing to tier_moves for every placement (including the automatic
// Holding drop on a fresh finish). Idempotent: calling it again is harmless.
export async function POST() {
  const { user, error } = await requireUser();
  if (error) return error;
  await pool.query(
    `insert into app_settings (user_id, key, value) values ($1, 'tier_fill_completed', 'true')
     on conflict (user_id, key) do update set value = 'true'`,
    [user.id]
  );
  return NextResponse.json({ ok: true });
}
