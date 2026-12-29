import { pool } from "@/lib/db";
import { todayLocalIso } from "@/app/shared/isoDate";
import { getTrackingYears } from "@/lib/trackingYears";
import type { BookSummary, DailyRow, FormatDailyRow, Goal, SeriesParent, TbrEntry } from "./types";

// Shared by /stats and /stats/compare -- same queries, same shapes, so a
// second scope-comparison view over this data needs zero new SQL.

async function getDailyRows(userId: string, startDate: string, today: string): Promise<DailyRow[]> {
  const { rows } = await pool.query<DailyRow>(
    `select to_char(date, 'YYYY-MM-DD') as date, sum(pages)::int as pages, bool_and(estimated) as estimated
     from daily_reading
     where user_id = $3 and date between $1 and $2
     group by date
     order by date asc`,
    [startDate, today, userId]
  );
  return rows;
}

// Only rows written through the /log flow carry a book_id (see migration
// 0008) -- that's what makes a physical-vs-audio split possible at all,
// since the format lives on the book, not the daily_reading row itself.
async function getFormatDailyRows(userId: string, startDate: string, today: string): Promise<FormatDailyRow[]> {
  const { rows } = await pool.query<FormatDailyRow>(
    `select to_char(dr.date, 'YYYY-MM-DD') as date, dr.pages, b.format_type, dr.book_id
     from daily_reading dr
     join books b on b.book_id = dr.book_id
     where dr.user_id = $3 and dr.book_id is not null and dr.date between $1 and $2
     order by dr.date asc`,
    [startDate, today, userId]
  );
  return rows;
}

async function getBooks(userId: string): Promise<Omit<BookSummary, "percentile" | "ratingsCount" | "promptAnswersCount">[]> {
  const { rows } = await pool.query<Omit<BookSummary, "percentile" | "ratingsCount" | "promptAnswersCount">>(
    `select book_id, title, cover_url, read_number, year_read, author, author_id::int as author_id, series, genre, subgenre, narrator,
            year_released, page_count, format_type, format_raw, review, indie,
            word_count::float8 as word_count, score::float8 as score,
            avg_pages_per_day::float8 as avg_pages_per_day,
            to_char(date_started, 'YYYY-MM-DD') as date_started,
            to_char(date_finished, 'YYYY-MM-DD') as date_finished, status
     from books
     where user_id = $1`,
    [userId]
  );
  return rows;
}

// For "The Ghost" -- the highest-rated book with no review, no radar
// ratings, and no card-prompt answers (most loved, least documented).
async function getDocumentationCounts(userId: string): Promise<{ ratings: Map<number, number>; prompts: Map<number, number> }> {
  const [ratingsRes, promptsRes] = await Promise.all([
    pool.query<{ book_id: number; n: number }>(
      `select r.book_id, count(*)::int as n from book_ratings r join books b on b.book_id = r.book_id
       where b.user_id = $1 group by r.book_id`,
      [userId]
    ),
    pool.query<{ book_id: number; n: number }>(
      `select pa.book_id, count(*)::int as n from prompt_answers pa join books b on b.book_id = pa.book_id
       where b.user_id = $1 group by pa.book_id`,
      [userId]
    ),
  ]);
  return {
    ratings: new Map(ratingsRes.rows.map((r) => [r.book_id, r.n])),
    prompts: new Map(promptsRes.rows.map((r) => [r.book_id, r.n])),
  };
}

async function getTbrEntries(userId: string): Promise<TbrEntry[]> {
  const { rows } = await pool.query<TbrEntry>(`select title, author, word_count from tbr where user_id = $1`, [userId]);
  return rows;
}

async function getAppSettings(userId: string): Promise<Record<string, string>> {
  const { rows } = await pool.query<{ key: string; value: string }>(`select key, value from app_settings where user_id = $1`, [
    userId,
  ]);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

// Percentile (1 = best, 0 = worst), scoped to the book's own year's ranked
// list -- comparable across years unlike a raw rank number, since it
// accounts for how many books that year actually had. Same formula as the
// dossier page's rank-color gradient (see app/books/[id]/rankColor.ts).
async function getPercentiles(userId: string): Promise<Map<number, number>> {
  const { rows } = await pool.query<{ book_id: number; rank: number; total: number }>(
    `select br.book_id, br.rank, cnt.total
     from book_rankings br
     join books b on b.book_id = br.book_id
     join (select r.list_id, count(*)::int as total
           from book_rankings r join books rb on rb.book_id = r.book_id
           where rb.user_id = $1 group by r.list_id) cnt
       on cnt.list_id = br.list_id
     where b.user_id = $1`,
    [userId]
  );
  const map = new Map<number, number>();
  for (const r of rows) {
    const percentile = r.total > 1 ? 1 - (r.rank - 1) / (r.total - 1) : 1;
    map.set(r.book_id, percentile);
  }
  return map;
}

async function getGoals(userId: string): Promise<Goal[]> {
  const { rows } = await pool.query<Goal>(`select year, pages_goal from reading_goals where user_id = $1 order by year asc`, [
    userId,
  ]);
  return rows;
}

async function getSeriesParents(): Promise<SeriesParent[]> {
  const { rows } = await pool.query<SeriesParent>(`select series, parent_series from series`);
  return rows;
}

async function getAllGenres(): Promise<string[]> {
  const { rows } = await pool.query<{ genre: string }>(`select genre from genres order by genre asc`);
  return rows.map((r) => r.genre);
}

export type StatsData = {
  dailyRows: DailyRow[];
  formatDailyRows: FormatDailyRow[];
  books: BookSummary[];
  goals: Goal[];
  seriesParents: SeriesParent[];
  allGenres: string[];
  tbrEntries: TbrEntry[];
  appSettings: Record<string, string>;
  today: string;
  currentYear: number;
  years: number[];
};

export async function getStatsData(userId: string): Promise<StatsData> {
  const today = todayLocalIso();
  const currentYear = Number(today.slice(0, 4));
  const { startDate, years } = await getTrackingYears(userId, currentYear);

  const [dailyRows, formatDailyRows, bookRows, goals, seriesParents, percentiles, allGenres, docCounts, tbrEntries, appSettings] =
    await Promise.all([
      getDailyRows(userId, startDate, today),
      getFormatDailyRows(userId, startDate, today),
      getBooks(userId),
      getGoals(userId),
      getSeriesParents(),
      getPercentiles(userId),
      getAllGenres(),
      getDocumentationCounts(userId),
      getTbrEntries(userId),
      getAppSettings(userId),
    ]);

  const books: BookSummary[] = bookRows.map((b) => ({
    ...b,
    percentile: percentiles.get(b.book_id) ?? null,
    ratingsCount: docCounts.ratings.get(b.book_id) ?? 0,
    promptAnswersCount: docCounts.prompts.get(b.book_id) ?? 0,
  }));

  return { dailyRows, formatDailyRows, books, goals, seriesParents, allGenres, tbrEntries, appSettings, today, currentYear, years };
}
