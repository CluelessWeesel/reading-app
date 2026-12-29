export type CurrentBookForLog = {
  book_id: number;
  position: number;
  title: string;
  author: string | null;
  format_type: string | null;
  page_count: number | null;
  // Audiobook length in minutes; with it the book logs by time unless
  // log_by_percent was switched on for it.
  audio_minutes: number | null;
  log_by_percent: boolean;
  cover_url: string | null;
  read_number?: number | null;
  date_started: string | null;
  last_log_date: string | null;
};

export type DailyReadingRow = {
  id: number;
  date: string;
  book_id: number | null;
  book_title: string | null;
  pages: number;
};
