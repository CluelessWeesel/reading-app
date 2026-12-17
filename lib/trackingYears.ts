import "server-only";
import { pool } from "@/lib/db";

export type TrackingYears = {
  // Jan 1 of the first tracked year -- the "all time" start for per-day
  // rates, streaks and the like.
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
export async function getTrackingYears(userId: string, currentYear: number): Promise<TrackingYears> {
  const { rows } = await pool.query<{ first_year: number | null }>(
    `select coalesce(
       (select extract(year from min(date))::int from daily_reading where user_id = $1 and pages > 0),
       (select extract(year from created_at)::int from profiles where user_id = $1)
     ) as first_year`,
    [userId]
  );
  const startYear = Math.min(rows[0]?.first_year ?? currentYear, currentYear);
  const years: number[] = [];
  for (let y = startYear; y <= currentYear; y++) years.push(y);
  return { startDate: `${startYear}-01-01`, startYear, years };
}
