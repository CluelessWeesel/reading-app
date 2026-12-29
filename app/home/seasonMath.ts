// Two more looks at "the season" for THE SEASON row, each over the last 1,
// 3 or 6 months: the best of what was finished, and the authors read for
// the first time (with how that compares to the same stretch 1-3 years ago).

export const SEASON_WINDOWS = ["1", "3", "6"] as const;
export type SeasonWindow = (typeof SEASON_WINDOWS)[number];
export const COMPARE_YEARS = [1, 2, 3] as const;

type SeasonBook = {
  book_id: number;
  title: string;
  author: string | null;
  author_id: number | null;
  score: number | null;
  date_finished: string | null;
  status?: string | null;
  // Where the book sits in its year's ranking (0-1, higher is better).
  percentile?: number | null;
};

function shiftMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(d, lastDay));
  return date.toISOString().slice(0, 10);
}

// [from, to] for a window ending `yearsBack` years before today.
function windowRange(today: string, window: SeasonWindow, yearsBack = 0): { from: string; to: string } {
  const to = shiftMonths(today, -12 * yearsBack);
  return { from: shiftMonths(to, -Number(window)), to };
}

export type SeasonPick = { bookId: number; title: string; author: string | null; score: number; dateFinished: string };

// Highest-scored finishes in the window; ties go to the more recent. The
// top one plus up to two runners-up.
function bestOf(books: SeasonBook[], range: { from: string; to: string }): SeasonPick[] | null {
  const picks = books
    .filter(
      (b): b is SeasonBook & { score: number; date_finished: string } =>
        b.score != null && b.date_finished != null && b.date_finished > range.from && b.date_finished <= range.to
    )
    .sort((a, b) => b.score - a.score || b.date_finished.localeCompare(a.date_finished))
    .slice(0, 3)
    .map((b) => ({ bookId: b.book_id, title: b.title, author: b.author, score: b.score, dateFinished: b.date_finished }));
  return picks.length > 0 ? picks : null;
}

export function computeBestOfSeason(books: SeasonBook[], today: string): Record<SeasonWindow, SeasonPick[] | null> | null {
  const byWindow = Object.fromEntries(SEASON_WINDOWS.map((w) => [w, bestOf(books, windowRange(today, w))])) as Record<
    SeasonWindow,
    SeasonPick[] | null
  >;
  return SEASON_WINDOWS.some((w) => byWindow[w]) ? byWindow : null;
}

export type NewVoice = { author: string; authorId: number | null; bookId: number; title: string; dateFinished: string };
export type NewVoicesWindow = {
  count: number;
  newest: NewVoice[];
  // By where the introducing book sits in your rankings, best first.
  best: NewVoice[];
  // New authors in the same months 1, 2 and 3 years earlier, with the year
  // that stretch ended in.
  compare: { yearsBack: number; year: number; count: number }[];
};

// Every author's first finished book of all time. An author with any
// "read, date unknown" book was read before anything dated, so is left out.
function firstBooks(books: SeasonBook[]): (SeasonBook & { date_finished: string })[] {
  const first = new Map<string, SeasonBook | "earlier">();
  for (const b of books) {
    const name = b.author?.trim();
    if (!name) continue;
    const prev = first.get(name);
    if (prev === "earlier") continue;
    if (b.date_finished == null) {
      if (b.status === "read") first.set(name, "earlier");
      continue;
    }
    if (!prev || b.date_finished < (prev.date_finished as string)) first.set(name, b);
  }
  return [...first.values()].filter((b): b is SeasonBook & { date_finished: string } => b !== "earlier");
}

export function computeNewVoices(books: SeasonBook[], today: string): Record<SeasonWindow, NewVoicesWindow | null> | null {
  const firsts = firstBooks(books);
  const inRange = (r: { from: string; to: string }) => firsts.filter((b) => b.date_finished > r.from && b.date_finished <= r.to);
  const toVoice = (b: SeasonBook & { date_finished: string }): NewVoice => ({
    author: b.author!.trim(),
    authorId: b.author_id,
    bookId: b.book_id,
    title: b.title,
    dateFinished: b.date_finished,
  });

  const byWindow = Object.fromEntries(
    SEASON_WINDOWS.map((w) => {
      const now = inRange(windowRange(today, w));
      if (now.length === 0) return [w, null];
      return [
        w,
        {
          count: now.length,
          newest: [...now].sort((a, b) => b.date_finished.localeCompare(a.date_finished)).slice(0, 3).map(toVoice),
          best: [...now]
            .sort((a, b) => (b.percentile ?? -1) - (a.percentile ?? -1) || (b.score ?? 0) - (a.score ?? 0))
            .slice(0, 3)
            .map(toVoice),
          compare: COMPARE_YEARS.map((k) => {
            const r = windowRange(today, w, k);
            return { yearsBack: k, year: Number(r.to.slice(0, 4)), count: inRange(r).length };
          }),
        },
      ];
    })
  ) as Record<SeasonWindow, NewVoicesWindow | null>;
  return SEASON_WINDOWS.some((w) => byWindow[w]) ? byWindow : null;
}
