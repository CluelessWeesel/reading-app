export type MemoryPen = {
  bookId: number;
  title: string;
  author: string | null;
  dateFinished: string;
  question: string | null; // null when the pick is a review, not a prompt answer
  text: string;
};

const MAX_CHARS = 280;

export function excerpt(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > MAX_CHARS ? `${trimmed.slice(0, MAX_CHARS).trimEnd()}…` : trimmed;
}

export type OnThisDayEntry = { bookId: number; title: string; year: number };

// A book started or finished on exactly yesterday's, today's or tomorrow's
// date in an earlier year. daysAway: -1 yesterday, 0 today, 1 tomorrow.
export type Anniversary = { bookId: number; title: string; kind: "started" | "finished"; yearsAgo: number; daysAway: -1 | 0 | 1 };

// Roughly 223 books over ~3.5 years means an *exact* calendar-day match is
// rare -- most individual days have nothing at all. A small window around
// today makes both widgets reliably non-empty on a typical visit while
// still reading as "around this time of year," not "randomly picked."
const WINDOW_DAYS = 4;
const REF_YEAR = 2000; // a leap year, so the Feb 29 case doesn't need special-casing

function dayOfYearDistance(isoA: string, isoB: string): number {
  const toDayOfYear = (iso: string): number => {
    const [, m, d] = iso.split("-").map(Number);
    return Math.floor((Date.UTC(REF_YEAR, m - 1, d) - Date.UTC(REF_YEAR, 0, 1)) / 86_400_000);
  };
  const diff = Math.abs(toDayOfYear(isoA) - toDayOfYear(isoB));
  return Math.min(diff, 366 - diff); // shorter way around the calendar (Dec 30 vs Jan 2 = 3, not 363)
}

export function computeOnThisDay(
  books: { book_id: number; title: string; date_finished: string | null }[],
  today: string,
  currentYear: number
): OnThisDayEntry[] {
  return books
    .filter(
      (b): b is typeof b & { date_finished: string } =>
        b.date_finished != null &&
        Number(b.date_finished.slice(0, 4)) < currentYear &&
        dayOfYearDistance(b.date_finished, today) <= WINDOW_DAYS
    )
    .map((b) => ({ bookId: b.book_id, title: b.title, year: Number(b.date_finished.slice(0, 4)) }))
    .sort((a, b) => b.year - a.year);
}

// Anniversaries are exact -- no buffer, unlike On This Day's window above:
// only yesterday, today or tomorrow's date, a whole number of years back.
// Checked against last, this and next year's date so it holds across New
// Year (a 31 Dec start is "tomorrow" on 30 Dec, "yesterday" on 1 Jan).
// 29 Feb has its anniversary on 28 Feb in other years.
function exactAnniversary(iso: string, today: string): { years: number; daysAway: -1 | 0 | 1 } | null {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  for (const year of [ty, ty - 1, ty + 1]) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const day = m === 2 && d === 29 && !leap ? 28 : d;
    const daysAway = (Date.UTC(year, m - 1, day) - todayMs) / 86_400_000;
    if ((daysAway === -1 || daysAway === 0 || daysAway === 1) && year - y >= 1) return { years: year - y, daysAway };
  }
  return null;
}

// Today first, then yesterday, then tomorrow.
const DAY_ORDER = { 0: 0, [-1]: 1, 1: 2 } as const;
const MAX_ANNIVERSARIES = 3;

export function computeAnniversaries(
  books: { book_id: number; title: string; date_started: string | null; date_finished: string | null }[],
  today: string
): Anniversary[] {
  const out: Anniversary[] = [];
  for (const b of books) {
    for (const [kind, iso] of [["started", b.date_started], ["finished", b.date_finished]] as const) {
      const a = iso ? exactAnniversary(iso, today) : null;
      if (a) out.push({ bookId: b.book_id, title: b.title, kind, yearsAgo: a.years, daysAway: a.daysAway });
    }
  }
  return out
    .sort((a, b) => DAY_ORDER[a.daysAway] - DAY_ORDER[b.daysAway] || a.yearsAgo - b.yearsAgo)
    .slice(0, MAX_ANNIVERSARIES);
}
