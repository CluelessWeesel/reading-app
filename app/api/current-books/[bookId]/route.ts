import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logForwardProgress } from "@/lib/logPosition";

const FORMAT_TYPES = new Set(["audio", "physical", "ebook"]);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

// Update reading position and/or fix a mistaken format_type; the log page
// also sets an audiobook's length and whether that book logs by percent.
export async function PATCH(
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
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { position, format_type, date, dominant_color, log_by_percent, audio_minutes } = body as Record<string, unknown>;

  if (position !== undefined && (!isFiniteNumber(position) || position < 0)) {
    return NextResponse.json({ error: "Position must be a non-negative number." }, { status: 400 });
  }
  if (format_type !== undefined && (typeof format_type !== "string" || !FORMAT_TYPES.has(format_type))) {
    return NextResponse.json({ error: "Format type must be audio, physical, or ebook." }, { status: 400 });
  }
  // The client sends its own local calendar date -- see app/api/log/route.ts
  // for why this can't just be Postgres's current_date.
  if (position !== undefined && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
    return NextResponse.json({ error: "Expected a date in YYYY-MM-DD format." }, { status: 400 });
  }
  if (dominant_color !== undefined && (typeof dominant_color !== "string" || !HEX_COLOR.test(dominant_color))) {
    return NextResponse.json({ error: "dominant_color must be a #rrggbb hex string." }, { status: 400 });
  }

  if (log_by_percent !== undefined && typeof log_by_percent !== "boolean") {
    return NextResponse.json({ error: "log_by_percent must be true or false." }, { status: 400 });
  }
  if (
    audio_minutes !== undefined &&
    audio_minutes !== null &&
    (!isFiniteNumber(audio_minutes) || !Number.isInteger(audio_minutes) || audio_minutes <= 0)
  ) {
    return NextResponse.json({ error: "Audiobook length must be a positive number of minutes." }, { status: 400 });
  }

  if (
    position === undefined &&
    format_type === undefined &&
    dominant_color === undefined &&
    log_by_percent === undefined &&
    audio_minutes === undefined
  ) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  if (position !== undefined) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const { rows: cbRows } = await client.query(
        `select cb.position::float8 as position, b.format_type, b.page_count
         from current_books cb join books b on b.book_id = cb.book_id
         where cb.book_id = $1 and cb.user_id = $2
         for update`,
        [bookIdNum, user.id]
      );
      if (cbRows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Not currently reading this book." }, { status: 404 });
      }
      const { position: currentPosition, format_type: formatType, page_count: pageCount } = cbRows[0];

      if (position > currentPosition) {
        // Forward progress -- log it, same as the nightly /log flow, so
        // quick-updating your page here shows up in the log's Edit tab too.
        const result = await logForwardProgress(
          client,
          user.id,
          bookIdNum,
          position,
          currentPosition,
          formatType,
          pageCount,
          date as string
        );
        if (!result.ok) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: result.error }, { status: result.status });
        }
      } else if (position < currentPosition) {
        // Backward correction (fixing a mistaken position) -- position is
        // independently authoritative, not derived from daily_reading, so
        // this doesn't touch the log. See app/api/log/[id]/route.ts.
        await client.query(`update current_books set position = $1 where book_id = $2 and user_id = $3`, [
          position,
          bookIdNum,
          user.id,
        ]);
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err);
      return NextResponse.json({ error: "Failed to update position." }, { status: 500 });
    } finally {
      client.release();
    }
  }
  if (format_type !== undefined) {
    await pool.query(`update books set format_type = $1 where book_id = $2 and user_id = $3`, [format_type, bookIdNum, user.id]);
  }
  if (dominant_color !== undefined) {
    await pool.query(`update current_books set dominant_color = $1 where book_id = $2 and user_id = $3`, [
      dominant_color,
      bookIdNum,
      user.id,
    ]);
  }

  if (log_by_percent !== undefined) {
    await pool.query(`update current_books set log_by_percent = $1 where book_id = $2 and user_id = $3`, [
      log_by_percent,
      bookIdNum,
      user.id,
    ]);
  }
  if (audio_minutes !== undefined) {
    await pool.query(`update books set audio_minutes = $1 where book_id = $2 and user_id = $3`, [
      audio_minutes,
      bookIdNum,
      user.id,
    ]);
  }

  const { rows } = await pool.query(
    `select
       cb.book_id, cb.position::float8 as position, cb.dominant_color, cb.log_by_percent,
       b.title, b.author, b.format_type, b.page_count, b.audio_minutes,
       b.word_count::float8 as word_count, b.cover_url,
       to_char(b.date_started, 'YYYY-MM-DD') as date_started
     from current_books cb
     join books b on b.book_id = cb.book_id
     where cb.book_id = $1 and cb.user_id = $2`,
    [bookIdNum, user.id]
  );
  if (rows.length === 0) {
    return NextResponse.json({ error: "Not currently reading this book." }, { status: 404 });
  }
  return NextResponse.json(rows[0]);
}

// Abandon a start entirely: delete the books row (cascades to current_books).
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { user, error } = await requireUser();
  if (error) return error;
  const { bookId } = await params;
  const bookIdNum = Number(bookId);
  if (!Number.isInteger(bookIdNum)) {
    return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
  }

  const { rowCount } = await pool.query(`delete from books where book_id = $1 and user_id = $2`, [bookIdNum, user.id]);
  if (rowCount === 0) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }
  return NextResponse.json({ book_id: bookIdNum });
}
