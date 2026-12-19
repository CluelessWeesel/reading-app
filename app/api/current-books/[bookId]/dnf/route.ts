import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// Mark DNF: the books row persists as a historical record (status='DNF'),
// but it stops being "currently reading". The body may carry the reader's
// local date ({ date: "YYYY-MM-DD" }) for dnf_on -- see app/api/log/route.ts
// for why Postgres's current_date (UTC) is wrong ahead of UTC; without one,
// the books_stamp_dnf_on trigger falls back to current_date.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { user, error } = await requireUser();
  if (error) return error;
  const { bookId } = await params;
  const bookIdNum = Number(bookId);
  if (!Number.isInteger(bookIdNum)) {
    return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const date = body?.date;
  const dnfOn = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rowCount } = await client.query(
      `update books set status = 'DNF', dnf_on = $3 where book_id = $1 and user_id = $2`,
      [bookIdNum, user.id, dnfOn]
    );
    if (rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }
    await client.query(`delete from current_books where book_id = $1 and user_id = $2`, [bookIdNum, user.id]);

    await client.query("COMMIT");
    return NextResponse.json({ book_id: bookIdNum, status: "DNF" });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return NextResponse.json({ error: "Failed to mark DNF." }, { status: 500 });
  } finally {
    client.release();
  }
}
