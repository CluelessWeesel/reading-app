import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;
  const { rows } = await pool.query(
    `select
       cb.book_id, cb.position::float8 as position,
       b.title, b.author, b.series, b.genre, b.subgenre, b.year_released, b.year_read,
       b.format_raw, b.format_type, b.page_count, b.narrator, b.reread, b.read_number,
       b.isbn, b.audio_minutes, b.status, b.cover_url, b.review, b.review_shared, b.legacy_notes,
       b.series_number::float8 as series_number,
       b.score::float8 as score,
       b.word_count::float8 as word_count,
       b.predicted_score::float8 as predicted_score,
       b.predicted_margin::float8 as predicted_margin,
       to_char(b.predicted_at, 'YYYY-MM-DD"T"HH24:MI:SS') as predicted_at,
       to_char(b.date_started, 'YYYY-MM-DD') as date_started,
       to_char(b.date_finished, 'YYYY-MM-DD') as date_finished
     from current_books cb
     join books b on b.book_id = cb.book_id
     where cb.user_id = $1
     order by cb.id asc`,
    [user.id]
  );
  return NextResponse.json(rows);
}
