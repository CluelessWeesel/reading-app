import "server-only";
import { pool } from "@/lib/db";

export type TrackingYears = {
  // Jan 1 of the first tracked year (or a pinned tracking_start day) -- the
  // "all time" start for per-day rates, streaks and the like.
  startDate: string;
  startYear: number;
  // startYear through currentYear inclusive, so a new year appears on its
  // own on Jan 1 rather than needing a code change.
  years: number[];
};

// A reader's tracked years start with the year of their first daily log
// with pages in it (for the owner, 2023 -- when logging began; a lone
// zero-page placeholder row on 2022-12-31 doesn't count), or the year their
// account was created if they haven't logged anything yet. Older finished books can
// predate this; they're history, not tracked reading.
//
// An imported reader (e.g. from Goodreads) has no daily logs, so the
// tracking_start setting (YYYY-MM-DD, app_settings) pins it instead: the day
// they started finishing books consistently, set at import time. It wins
// over both of the above.
export async function getTrackingYears(userId: string, currentYear: number): Promise<TrackingYears> {
  const { rows } = await pool.query<{ pinned: string | null; first_year: number | null }>(
    `select (select value from app_settings where user_id = $1 and key = 'tracking_start') as pinned,
            coalesce(
              (select extract(year from min(date))::int from daily_reading where user_id = $1 and pages > 0),
              (select extract(year from created_at)::int from profiles where user_id = $1)
            ) as first_year`,
    [userId]
  );
  const pinned = rows[0]?.pinned && /^\d{4}-\d{2}-\d{2}$/.test(rows[0].pinned) ? rows[0].pinned : null;
  const startYear = Math.min(pinned ? Number(pinned.slice(0, 4)) : rows[0]?.first_year ?? currentYear, currentYear);
  const years: number[] = [];
  for (let y = startYear; y <= currentYear; y++) years.push(y);
  return { startDate: pinned && startYear === Number(pinned.slice(0, 4)) ? pinned : `${startYear}-01-01`, startYear, years };
}
