// Whether a book counts as read. Normally that's having a finish date, but
// an imported "read, date unknown" book (status 'read', no date_finished --
// see scripts/import-goodreads.ts) is read too: it counts in all-time
// totals, just towards no year. Mirrors the SQL
// "(date_finished is not null or status = 'read')".
export function isFinished(b: { date_finished: string | null; status?: string | null }): boolean {
  return b.date_finished != null || b.status === "read";
}
