export type RankedRow = {
  book_id: number | null;
  rank: number;
  title: string;
  author: string | null;
  author_id: number | null;
  cover_url: string | null;
  score: number | null;
  had_star: boolean;
  read_number?: number | null;
};

export type UnrankedRow = {
  book_id: number;
  title: string;
  author: string | null;
  author_id: number | null;
  cover_url: string | null;
  score: number | null;
  read_number?: number | null;
};

export type Movement = { old_rank: number | null; new_rank: number };

export type AdjustmentEvent = {
  kind: "rank" | "score";
  book_id: number;
  title: string;
  old_val: number | null;
  new_val: number | null;
  reason: string;
  changed_at: string;
};

export type AdjustmentWindowData = {
  year: number;
  isOpen: boolean;
  usedCount: number;
  limit: number;
  events: AdjustmentEvent[];
};

export type YearData = {
  year: number;
  ranked: RankedRow[];
  unranked: UnrankedRow[];
  movements: Record<number, Movement>;
};

// The three series_rankings lists -- fixed, manually curated, no year
// dimension. list_name is free text in the DB (no CHECK constraint), so this
// is the app-side source of truth for which values are valid.
export const SERIES_LIST_NAMES = [
  "Series Manually Ranked (1+ Books)",
  "Main Series Manually Ranked",
  "Sub Series Manually Ranked",
] as const;

export type SeriesListName = (typeof SERIES_LIST_NAMES)[number];

export const STATUS_FLAGS = ["Complete", "Not Complete", "Unpublished"] as const;
export type StatusFlag = (typeof STATUS_FLAGS)[number];

export type SeriesRankedRow = {
  rank: number;
  series: string;
  // 1 = the series' first read; 2+ = its "— read #2" row (migration 0057).
  read_number: number;
  status_flag: StatusFlag;
  books_read: number;
  avg_score: number | null;
  // Taken off this list by the reader: kept below the ranked rows, out of
  // the counts, never re-added.
  hidden: boolean;
};

// One link in the shared series family tree (series.parent_series).
export type SeriesTreeLink = { series: string; parent: string; locked: boolean };

// The family-tree panel's data: the links in every family the reader has a
// book in, and the series names they can pick from when adding one.
export type SeriesTreeData = { links: SeriesTreeLink[]; options: string[] };
