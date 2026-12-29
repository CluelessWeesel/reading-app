import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// Marks a Holding book as never to be tiered (or undoes it): it stays in
// Holding but stops counting toward the board's size (tierMath.ts).
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  const { book_id, not_for_tiering } = (body ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(book_id) || typeof not_for_tiering !== "boolean") {
    return NextResponse.json({ error: "Expected { book_id, not_for_tiering }." }, { status: 400 });
  }
  const { rowCount } = await pool.query(
    `update book_tiers set not_for_tiering = $3 where user_id = $1 and book_id = $2 and tier = 'holding'`,
    [user.id, book_id, not_for_tiering]
  );
  if (!rowCount) return NextResponse.json({ error: "That book isn't in Holding." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
