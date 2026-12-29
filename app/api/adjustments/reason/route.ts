import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// The reason already given for a book's adjustment this year (rank move or
// score change), if any -- a book counts once toward the budget however it's
// adjusted (adjustmentBudget.ts), so a second change to it reuses this
// instead of asking again.
export async function GET(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const bookId = Number(request.nextUrl.searchParams.get("book_id"));
  const year = Number(request.nextUrl.searchParams.get("year"));
  if (!Number.isInteger(bookId) || !Number.isInteger(year)) {
    return NextResponse.json({ error: "book_id and year are required." }, { status: 400 });
  }
  const { rows } = await pool.query<{ reason: string }>(
    `select reason from (
       select reason, changed_at from rank_changes where user_id = $1 and book_id = $2 and year = $3 and reason is not null
       union all
       select reason, changed_at from score_changes where user_id = $1 and book_id = $2 and year = $3 and reason is not null
     ) r order by changed_at desc limit 1`,
    [user.id, bookId, year]
  );
  return NextResponse.json({ reason: rows[0]?.reason ?? null });
}
