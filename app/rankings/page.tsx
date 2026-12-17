import { pool } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { getTrackingYears } from "@/lib/trackingYears";
import { getAllBookHonours, getSealedYears } from "../weesels/data";
import { todayLocalIso } from "../shared/isoDate";
import { computeAdjustmentWindow } from "../shared/adjustmentWindow";
import { ADJUSTMENT_LIMIT } from "../shared/adjustmentBudget";
import { RankingsShell } from "./RankingsShell";
import { getSeriesRankingsData } from "./seriesData";
import { SERIES_LIST_NAMES } from "./types";
import type { AdjustmentEvent, AdjustmentWindowData, RankedRow, UnrankedRow, YearData } from "./types";

export const dynamic = "force-dynamic";


async function getHoldingCount(userId: string): Promise<number> {
  const { rows } = await pool.query<{ n: number }>(
    `select count(*)::int as n from book_tiers where user_id = $1 and tier = 'holding'`,
    [userId]
  );
  return rows[0].n;
}

async function getRankingsData(userId: string, YEARS: number[]): Promise<Record<number, YearData>> {
  const [rankedRes, unrankedRes, movementsRes] = await Promise.all([
    pool.query<RankedRow & { year: number }>(
      `select br.year, br.rank, br.book_id, br.title, br.score::float8 as score, br.had_star,
              b.author, b.author_id::int as author_id, b.cover_url
       from book_rankings br
       left join books b on b.book_id = br.book_id
       where br.user_id = $2 and br.year = any($1)
       order by br.year asc, br.rank asc`,
      [YEARS, userId]
    ),
    pool.query<UnrankedRow & { year: number }>(
      `select b.book_id, b.year_read as year, b.title, b.author, b.author_id::int as author_id, b.cover_url, b.score::float8 as score
       from books b
       where b.user_id = $2 and b.year_read = any($1)
         and not exists (select 1 from book_rankings br where br.book_id = b.book_id)
       order by b.year_read asc, b.title asc`,
      [YEARS, userId]
    ),
    pool.query<{ book_id: number; year: number; old_rank: number | null; new_rank: number }>(
      `select distinct on (book_id, year) book_id, year, old_rank, new_rank
       from rank_changes
       where user_id = $2 and year = any($1)
       order by book_id, year, changed_at desc`,
      [YEARS, userId]
    ),
  ]);

  const byYear: Record<number, YearData> = {};
  for (const year of YEARS) byYear[year] = { year, ranked: [], unranked: [], movements: {} };

  for (const row of rankedRes.rows) byYear[row.year]?.ranked.push(row);
  for (const row of unrankedRes.rows) byYear[row.year]?.unranked.push(row);
  for (const row of movementsRes.rows) {
    const bucket = byYear[row.year];
    if (bucket) bucket.movements[row.book_id] = { old_rank: row.old_rank, new_rank: row.new_rank };
  }

  return byYear;
}

// One year's adjustment history -- "reason is not null" is what marks a row
// as a genuine adjustment event rather than a plain rank/score edit (see
// migration 0025). isOpen is passed in rather than derived here, since only
// one year (computeAdjustmentWindow's target) is ever actually open at a
// time -- every other year calling this is always closed/read-only.
async function getAdjustmentWindowDataForYear(userId: string, year: number, isOpen: boolean): Promise<AdjustmentWindowData> {
  const { rows } = await pool.query<{
    kind: "rank" | "score";
    book_id: number;
    title: string;
    old_val: number | null;
    new_val: number | null;
    reason: string;
    changed_at: string;
  }>(
    `select 'rank' as kind, rc.book_id, b.title, rc.old_rank::float8 as old_val, rc.new_rank::float8 as new_val,
            rc.reason, to_char(rc.changed_at, 'YYYY-MM-DD"T"HH24:MI:SS') as changed_at
     from rank_changes rc
     join books b on b.book_id = rc.book_id
     where rc.user_id = $2 and rc.year = $1 and rc.reason is not null
     union all
     select 'score' as kind, sc.book_id, b.title, sc.old_score::float8 as old_val, sc.new_score::float8 as new_val,
            sc.reason, to_char(sc.changed_at, 'YYYY-MM-DD"T"HH24:MI:SS') as changed_at
     from score_changes sc
     join books b on b.book_id = sc.book_id
     where sc.user_id = $2 and sc.year = $1 and sc.reason is not null
     order by changed_at desc`,
    [year, userId]
  );

  const usedCount = new Set(rows.map((r) => r.book_id)).size;
  return { year, isOpen, usedCount, limit: ADJUSTMENT_LIMIT, events: rows as AdjustmentEvent[] };
}

// One panel's worth of data per year that has actually REACHED its own
// Dec25-Jan31 window (year <= live.year) -- not every year in YEARS.
// A year still being actively read (classifyYearEdit's "current" bucket,
// e.g. this year before its own window has even opened) has no window to
// show at all, open or closed, and must be left out entirely rather than
// mislabeled "closed" -- there's a real difference between "this window
// ran and finished" and "this window hasn't happened yet." Previously only
// computeAdjustmentWindow's single target year ever got fetched at all, so
// every other past year's tab had nothing to render regardless of whether
// it actually had adjustment history logged.
async function getAdjustmentWindows(
  userId: string,
  YEARS: number[],
  today: string
): Promise<Record<number, AdjustmentWindowData>> {
  const live = computeAdjustmentWindow(today);
  const eligibleYears = YEARS.filter((year) => year <= live.year);
  const results = await Promise.all(
    eligibleYears.map((year) => getAdjustmentWindowDataForYear(userId, year, year === live.year && live.isOpen))
  );
  return Object.fromEntries(results.map((r) => [r.year, r]));
}

export default async function RankingsPage() {
  const userId = await requireUserId();
  const today = todayLocalIso();
  const { years: YEARS } = await getTrackingYears(userId, Number(today.slice(0, 4)));
  const [data, bookHonours, sealedYears, seriesData, mainSeriesData, subSeriesData, adjustmentWindows, holdingCount] =
    await Promise.all([
      getRankingsData(userId, YEARS),
      getAllBookHonours(userId),
      getSealedYears(userId),
      getSeriesRankingsData(userId, SERIES_LIST_NAMES[0]),
      getSeriesRankingsData(userId, SERIES_LIST_NAMES[1]),
      getSeriesRankingsData(userId, SERIES_LIST_NAMES[2]),
      getAdjustmentWindows(userId, YEARS, today),
      getHoldingCount(userId),
    ]);
  const currentYear = new Date().getFullYear();
  const defaultYear = YEARS.includes(currentYear) ? currentYear : YEARS[YEARS.length - 1];

  return (
    <RankingsShell
      bookData={data}
      years={YEARS}
      defaultYear={defaultYear}
      bookHonours={Object.fromEntries(bookHonours)}
      sealedYears={Array.from(sealedYears)}
      seriesData={seriesData}
      mainSeriesData={mainSeriesData}
      subSeriesData={subSeriesData}
      adjustmentWindows={adjustmentWindows}
      holdingCount={holdingCount}
    />
  );
}
