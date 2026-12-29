import { addIsoDays } from "../shared/isoDate";

// Two more looks at "the season" -- the last three months -- for THE SEASON
// row: the best of what was finished, and the authors read for the first time.
const SEASON_DAYS = 90;

type SeasonBook = {
  book_id: number;
  title: string;
  author: string | null;
  author_id: number | null;
  score: number | null;
  date_finished: string | null;
  status?: string | null;
};

export type SeasonPick = { bookId: number; title: string; author: string | null; score: number; dateFinished: string };

// Highest-scored finishes of the last three months; ties go to the more
// recent. The top one plus up to two runners-up.
export function computeBestOfSeason(books: SeasonBook[], today: string): SeasonPick[] | null {
  const from = addIsoDays(today, -SEASON_DAYS);
  const picks = books
    .filter((b): b is SeasonBook & { score: number; date_finished: string } => b.score != null && b.date_finished != null && b.date_finished >= from)
    .sort((a, b) => b.score - a.score || b.date_finished.localeCompare(a.date_finished))
    .slice(0, 3)
    .map((b) => ({ bookId: b.book_id, title: b.title, author: b.author, score: b.score, dateFinished: b.date_finished }));
  return picks.length > 0 ? picks : null;
}

export type NewVoice = { author: string; authorId: number | null; bookId: number; title: string; dateFinished: string };
export type NewVoices = { count: number; voices: NewVoice[] };

// Authors whose first finished book of all time was in the last three
// months -- the book that introduced each, newest first. An author with any
// "read, date unknown" book was read before, so they don't count.
export function computeNewVoices(books: SeasonBook[], today: string): NewVoices | null {
  const from = addIsoDays(today, -SEASON_DAYS);
  const firstByAuthor = new Map<string, SeasonBook | "earlier">();
  for (const b of books) {
    const name = b.author?.trim();
    if (!name) continue;
    const prev = firstByAuthor.get(name);
    if (prev === "earlier") continue;
    if (b.date_finished == null) {
      if (b.status === "read") firstByAuthor.set(name, "earlier");
      continue;
    }
    if (!prev || b.date_finished < (prev.date_finished as string)) firstByAuthor.set(name, b);
  }
  const voices = [...firstByAuthor]
    .flatMap(([author, first]) =>
      first !== "earlier" && first.date_finished && first.date_finished >= from
        ? [{ author, authorId: first.author_id, bookId: first.book_id, title: first.title, dateFinished: first.date_finished }]
        : []
    )
    .sort((a, b) => b.dateFinished.localeCompare(a.dateFinished));
  return voices.length > 0 ? { count: voices.length, voices: voices.slice(0, 3) } : null;
}
