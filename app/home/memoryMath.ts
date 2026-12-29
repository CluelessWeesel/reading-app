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

// daysAway: when this year's anniversary falls relative to today -- 0 is
// today, -1 yesterday, 2 the day after tomorrow -- so the widgets can say
// so instead of calling everything in the window "today"; `when` is that
// in words (anniversaryDayLabel).
export type OnThisDayEntry = { bookId: number; title: string; year: number; daysAway: number; when: string };

export type Anniversary = { bookId: number; title: string; yearsAgo: number; daysAway: number; when: string };

// Roughly 223 books over ~3.5 years means an *exact* calendar-day match is
// rare -- most individual days have nothing at all. A small window around
// today makes both widgets reliably non-empty on a typical visit while
// still reading as "around this time of year," not "randomly picked."
const WINDOW_DAYS = 4;

function utcDay(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

// The anniversary of `iso` nearest today, if it's within the window and at
// least a full year on. Checks last, this and next year's date so the
// window works across New Year (30 Dec seen on 2 Jan is 3 days back) --
// and the year count comes from that actual anniversary, not the calendar
// year, so something started days ago never counts as "a year ago".
// 29 Feb has its anniversary on 28 Feb in other years.
function nearestAnniversary(iso: string, today: string, windowDays = WINDOW_DAYS): { years: number; daysAway: number } | null {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const todayDay = utcDay(ty, tm, td);
  for (const year of [ty, ty - 1, ty + 1]) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const day = m === 2 && d === 29 && !leap ? 28 : d;
    const daysAway = utcDay(year, m, day) - todayDay;
    if (Math.abs(daysAway) <= windowDays && year - y >= 1) return { years: year - y, daysAway };
  }
  return null;
}

export function computeOnThisDay(
  books: { book_id: number; title: string; date_finished: string | null }[],
  today: string
): OnThisDayEntry[] {
  return books
    .flatMap((b) => {
      const a = b.date_finished ? nearestAnniversary(b.date_finished, today) : null;
      return a ? [{ bookId: b.book_id, title: b.title, year: Number(b.date_finished!.slice(0, 4)), daysAway: a.daysAway, when: anniversaryDayLabel(a.daysAway, today) }] : [];
    })
    .sort((a, b) => Math.abs(a.daysAway) - Math.abs(b.daysAway) || b.year - a.year);
}

// Anniversaries only look at yesterday, today and tomorrow (not the wider
// window above) -- bare some days for now, full most days once there are a
// few more years of start dates.
const DAY_ORDER: Record<number, number> = { 0: 0, [-1]: 1, 1: 2 };

export function computeAnniversaries(
  books: { book_id: number; title: string; date_started: string | null }[],
  today: string
): Anniversary[] {
  return books
    .flatMap((b) => {
      const a = b.date_started ? nearestAnniversary(b.date_started, today, 1) : null;
      return a ? [{ bookId: b.book_id, title: b.title, yearsAgo: a.years, daysAway: a.daysAway, when: anniversaryDayLabel(a.daysAway, today) }] : [];
    })
    // Today first, then yesterday, then tomorrow; at most three.
    .sort((a, b) => DAY_ORDER[a.daysAway] - DAY_ORDER[b.daysAway] || a.yearsAgo - b.yearsAgo)
    .slice(0, 3);
}

// "today" / "yesterday" / "tomorrow" / "on 27 Dec" -- the anniversary's
// actual day, given how far it is from today.
function anniversaryDayLabel(daysAway: number, today: string): string {
  if (daysAway === 0) return "today";
  if (daysAway === -1) return "yesterday";
  if (daysAway === 1) return "tomorrow";
  const [ty, tm, td] = today.split("-").map(Number);
  const date = new Date(Date.UTC(ty, tm - 1, td + daysAway));
  return `on ${date.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" })}`;
}
