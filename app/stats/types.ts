// estimated: filled in for history that was never logged (migration 0052) --
// counts for page totals and pace, never for habit stats (streaks etc.).
export type DailyRow = { date: string; pages: number; estimated?: boolean };
// book_id is present whenever the row came through the /log flow (see
// migration 0008) -- that's what makes both the format split (join to
// books.format_type) and per-book records (The Possession) possible.
export type FormatDailyRow = { date: string; pages: number; format_type: string; book_id: number };
export type BookSummary = {
  book_id: number;
  title: string;
  cover_url: string | null;
  read_number?: number | null;
  year_read: number;
  author: string;
  author_id: number | null;
  series: string | null;
  genre: string | null;
  subgenre: string | null;
  narrator: string | null;
  year_released: number | null;
  page_count: number;
  word_count: number | null;
  score: number | null;
  review: string | null;
  indie: boolean | null;
  format_type: string | null;
  format_raw: string | null;
  date_started: string | null;
  date_finished: string | null;
  // 'read' with no date_finished = read, date unknown (see isFinished).
  status: string | null;
  avg_pages_per_day: number | null;
  ratingsCount: number;
  promptAnswersCount: number;
  // 1 = best (rank 1 of its year's list), 0 = worst; null if never ranked.
  // Comparable across years unlike a raw rank number, since it accounts for
  // how many books were ranked that year.
  percentile: number | null;
};
export type Goal = { year: number; pages_goal: number };
export type SeriesParent = { series: string; parent_series: string | null };
// word_count looks NOT NULL in the original schema but was relaxed later
// (migration 0003) -- real data has ~274 rows with no word count.
export type TbrEntry = { title: string; author: string | null; word_count: number | null };

// "all" carries its own start -- Jan 1 of the reader's first tracked year
// (see lib/trackingYears.ts) -- so all-time per-day rates are measured from
// when that reader actually started, not from one fixed date for everyone.
export type Scope = { kind: "year"; year: number } | { kind: "all"; start: string };

export type ProjectionInfo = { projectedTotal: number; verdict: "on track" | "behind pace" };
export type PastYearVerdict = { finalTotal: number; verdict: "met" | "missed" };

export type FormatStat = { avgPages: number; days: number } | null;

export type ScopeData = {
  scope: Scope;
  start: string;
  end: string;
  totalDays: number;
  series: { date: string; pages: number; cumulative: number }[];
  totalPages: number;
  readingDays: number;
  bestStreak: number;
  currentStreak: number | null;
  booksFinished: number;
  avgBookLength: number | null;
  totalWordsEstimate: number;
  pagesPerDay: number;
  wordsPerDay: number;
  goal: number | null;
  projection: ProjectionInfo | null;
  pastYearVerdict: PastYearVerdict | null;
  formatSplit: { physical: FormatStat; audio: FormatStat; hasSplitData: boolean };
};
