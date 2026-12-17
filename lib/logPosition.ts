import type { PoolClient } from "pg";
import { computePagesDelta, maxPosition, pagesToPositionUnits } from "@/app/shared/positionMath";

export type LogPositionResult =
  | { ok: true; delta: number }
  | { ok: false; status: number; error: string };

// Records forward reading progress: computes the pages delta since baseline
// (backing out anything already logged today so re-entering the same day
// doesn't double count), upserts today's daily_reading row, and updates
// current_books.position. Caller must already be inside a transaction and
// have confirmed newPosition > currentPosition before calling this -- this
// is the one code path that should ever write a daily_reading row from a
// position change, so both the quick-update button and the nightly /log
// flow route through it and stay consistent. Callers must already have
// checked the book belongs to userId (the composite FK on daily_reading
// would reject a mismatch anyway).
export async function logForwardProgress(
  client: PoolClient,
  userId: string,
  bookId: number,
  newPosition: number,
  currentPosition: number,
  formatType: string | null,
  pageCount: number | null,
  date: string
): Promise<LogPositionResult> {
  const max = maxPosition(formatType, pageCount);
  if (max != null && newPosition > max) {
    return {
      ok: false,
      status: 400,
      error: formatType === "audio" ? "Percent can't go past 100." : `That's past the end of the book (${max} pages).`,
    };
  }

  const { rows: todayRows } = await client.query(
    `select pages from daily_reading where date = $1 and book_id = $2 and user_id = $3`,
    [date, bookId, userId]
  );
  const alreadyLoggedToday = todayRows[0]?.pages ?? 0;
  // alreadyLoggedToday is always in pages (daily_reading's unit); currentPosition
  // is in the format's own unit (percent for audio, pages for physical/ebook) --
  // converting before subtracting avoids mixing percent and pages for audio books.
  const baseline = currentPosition - pagesToPositionUnits(alreadyLoggedToday, formatType, pageCount);

  const delta = computePagesDelta(newPosition, baseline, formatType, pageCount);
  if (delta === null) {
    return {
      ok: false,
      status: 400,
      error: "This audio book has no page count set, so pages can't be computed from percent yet.",
    };
  }

  await client.query(
    `insert into daily_reading (user_id, date, book_id, pages)
     values ($1, $2, $3, $4)
     on conflict (date, book_id) do update set pages = excluded.pages`,
    [userId, date, bookId, delta]
  );
  await client.query(`update current_books set position = $1 where book_id = $2 and user_id = $3`, [newPosition, bookId, userId]);

  return { ok: true, delta };
}
