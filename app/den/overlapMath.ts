// What two readers' shelves have in common. Books on different accounts are
// separate rows, so "the same book" means the same title + author -- the
// same rule lib/sharedCover.ts uses for covers, so the two can't disagree.

// Mirrors lib/sharedCover.ts's NORMALIZED_TITLE: lowercased, trailing
// "(Series, #1)" dropped, leading "the" optional, punctuation ignored.
export function bookKey(title: string, author: string | null): string {
  const t = title
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, "");
  return `${t}|${(author ?? "").trim().toLowerCase()}`;
}

export type ShelfBook = {
  bookId: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  score: number | null;
  dateFinished: string | null;
  genre: string | null;
  dnf: boolean;
  reading: boolean;
};
export type TbrBook = { title: string; author: string | null; coverUrl: string | null; genre: string | null };

// tbr is null when it isn't shared with the viewer; readingVisible is
// false when their Library isn't (current reads and DNFs live there).
export type Shelf = { books: ShelfBook[]; tbr: TbrBook[] | null; readingVisible: boolean };

// The shared shelf's filters. Genre and search narrow every list; year
// narrows by when a book was finished (by either of you, for books you
// both read) and leaves TBR-only lists alone, since nothing on a TBR has
// a year yet.
export type ShelfFilter = { year: number | null; genre: string | null; q: string };
export const NO_FILTER: ShelfFilter = { year: null, genre: null, q: "" };

export type BothRead = {
  title: string;
  author: string | null;
  coverUrl: string | null;
  genre: string | null;
  // Mine, for linking to my own /books page.
  myBookId: number;
  myScore: number | null;
  theirScore: number | null;
  myFinished: string | null;
  theirFinished: string | null;
};

export type TasteMatch = { percent: number; avgGap: number; rated: number };

export type Overlap = {
  bothRead: BothRead[];
  tasteMatch: TasteMatch | null;
  sharedAuthors: { author: string; mine: number; theirs: number }[];
  // Their finished books sitting on my TBR -- with their verdict.
  theirReadOnMyTbr: (TbrBook & { theirScore: number | null })[];
  // Null when their TBR isn't shared with me.
  myReadOnTheirTbr: (TbrBook & { myScore: number | null; myBookId: number })[] | null;
  bothTbr: TbrBook[] | null;
  // Null when their library (and so what they're reading) isn't shared.
  readingTogether: { title: string; author: string | null; coverUrl: string | null }[] | null;
  bothDnf: { title: string; author: string | null; coverUrl: string | null }[];
  // Their 4.5+ books I haven't read and haven't queued.
  steal: { title: string; author: string | null; coverUrl: string | null; theirScore: number }[];
};

const MIN_RATED_FOR_MATCH = 3;

// Average star gap on books you both rated, as a 0-100 match: identical
// scores = 100, an average gap of 2.5 stars or more = 0. Linear, so it's
// explainable in one line ("you're 0.4 stars apart on average").
export function tasteMatch(pairs: { a: number; b: number }[]): TasteMatch | null {
  if (pairs.length < MIN_RATED_FOR_MATCH) return null;
  const avgGap = pairs.reduce((s, p) => s + Math.abs(p.a - p.b), 0) / pairs.length;
  return { percent: Math.round(Math.max(0, 1 - avgGap / 2.5) * 100), avgGap, rated: pairs.length };
}

function finished(b: ShelfBook): boolean {
  return b.dateFinished != null && !b.dnf;
}

function byKey<T extends { title: string; author: string | null }>(list: T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const b of list) {
    const k = bookKey(b.title, b.author);
    // Rereads: keep the latest finish (lists come ordered oldest-first).
    m.set(k, b);
  }
  return m;
}

export function computeOverlap(mine: Shelf, theirs: Shelf, filter: ShelfFilter = NO_FILTER): Overlap {
  const q = filter.q.trim().toLowerCase();
  const keep = <T extends { title: string; author: string | null; genre: string | null }>(b: T) =>
    (filter.genre == null || b.genre === filter.genre) &&
    (!q || b.title.toLowerCase().includes(q) || (b.author ?? "").toLowerCase().includes(q));
  const inYear = (date: string | null) => filter.year == null || (date != null && date.startsWith(`${filter.year}-`));

  const myBooks = mine.books.filter(keep);
  const theirBooks = theirs.books.filter(keep);
  const myRead = byKey(myBooks.filter(finished));
  const theirRead = byKey(theirBooks.filter(finished));

  const bothRead: BothRead[] = [];
  for (const [k, m] of myRead) {
    const t = theirRead.get(k);
    if (!t || !(inYear(m.dateFinished) || inYear(t.dateFinished))) continue;
    bothRead.push({
      title: m.title,
      author: m.author,
      coverUrl: m.coverUrl ?? t.coverUrl,
      genre: m.genre ?? t.genre,
      myBookId: m.bookId,
      myScore: m.score,
      theirScore: t.score,
      myFinished: m.dateFinished,
      theirFinished: t.dateFinished,
    });
  }
  bothRead.sort((a, b) => (b.myFinished ?? "").localeCompare(a.myFinished ?? ""));

  const match = tasteMatch(
    bothRead.filter((b) => b.myScore != null && b.theirScore != null).map((b) => ({ a: b.myScore!, b: b.theirScore! }))
  );

  const countAuthors = (books: Map<string, ShelfBook>) => {
    const counts = new Map<string, { name: string; n: number }>();
    for (const b of books.values()) {
      if (!b.author || !inYear(b.dateFinished)) continue;
      const k = b.author.trim().toLowerCase();
      counts.set(k, { name: b.author.trim(), n: (counts.get(k)?.n ?? 0) + 1 });
    }
    return counts;
  };
  const myAuthors = countAuthors(myRead);
  const theirAuthors = countAuthors(theirRead);
  const sharedAuthors = [...myAuthors.entries()]
    .filter(([k]) => theirAuthors.has(k))
    .map(([k, v]) => ({ author: v.name, mine: v.n, theirs: theirAuthors.get(k)!.n }))
    .sort((a, b) => Math.min(b.mine, b.theirs) - Math.min(a.mine, a.theirs) || b.mine + b.theirs - (a.mine + a.theirs))
    .slice(0, 10);

  const myTbr = byKey((mine.tbr ?? []).filter(keep));
  const theirTbr = theirs.tbr ? byKey(theirs.tbr.filter(keep)) : null;

  const theirReadOnMyTbr = [...myTbr.entries()]
    .filter(([k]) => theirRead.has(k) && inYear(theirRead.get(k)!.dateFinished))
    .map(([k, b]) => ({ ...b, coverUrl: b.coverUrl ?? theirRead.get(k)!.coverUrl, theirScore: theirRead.get(k)!.score }))
    .sort((a, b) => (b.theirScore ?? 0) - (a.theirScore ?? 0));

  const myReadOnTheirTbr = theirTbr
    ? [...theirTbr.entries()]
        .filter(([k]) => myRead.has(k) && inYear(myRead.get(k)!.dateFinished))
        .map(([k, b]) => ({ ...b, coverUrl: myRead.get(k)!.coverUrl ?? b.coverUrl, myScore: myRead.get(k)!.score, myBookId: myRead.get(k)!.bookId }))
        .sort((a, b) => (b.myScore ?? 0) - (a.myScore ?? 0))
    : null;

  const bothTbr = theirTbr && filter.year == null ? [...myTbr.entries()].filter(([k]) => theirTbr.has(k)).map(([, b]) => b) : theirTbr ? [] : null;

  const myReading = byKey(myBooks.filter((b) => b.reading));
  const readingTogether = theirs.readingVisible
    ? theirBooks
        .filter((b) => b.reading && myReading.has(bookKey(b.title, b.author)))
        .map((b) => ({ title: b.title, author: b.author, coverUrl: myReading.get(bookKey(b.title, b.author))!.coverUrl ?? b.coverUrl }))
    : null;

  const myDnf = byKey(myBooks.filter((b) => b.dnf));
  const bothDnf = theirBooks
    .filter((b) => b.dnf && myDnf.has(bookKey(b.title, b.author)))
    .map((b) => ({ title: b.title, author: b.author, coverUrl: b.coverUrl }));

  // Everything I've touched, unfiltered -- a book I've read in another
  // genre/year still isn't one to steal.
  const myAll = new Set([...mine.books.map((b) => bookKey(b.title, b.author)), ...(mine.tbr ?? []).map((b) => bookKey(b.title, b.author))]);
  const steal = [...theirRead.entries()]
    .filter(([k, b]) => !myAll.has(k) && b.score != null && b.score >= 4.5 && inYear(b.dateFinished))
    .map(([, b]) => b)
    .sort((a, b) => b.score! - a.score! || (b.dateFinished ?? "").localeCompare(a.dateFinished ?? ""))
    .slice(0, 12)
    .map((b) => ({ title: b.title, author: b.author, coverUrl: b.coverUrl, theirScore: b.score! }));

  return { bothRead, tasteMatch: match, sharedAuthors, theirReadOnMyTbr, myReadOnTheirTbr, bothTbr, readingTogether, bothDnf, steal };
}

// What the filters can offer: every finish year and genre on either shelf.
export function filterOptions(mine: Shelf, theirs: Shelf): { years: number[]; genres: string[] } {
  const all = [...mine.books, ...theirs.books];
  const years = new Set(all.map((b) => b.dateFinished?.slice(0, 4)).filter((y): y is string => Boolean(y)).map(Number));
  const genres = new Set([...all, ...(mine.tbr ?? []), ...(theirs.tbr ?? [])].map((b) => b.genre).filter((g): g is string => Boolean(g)));
  return { years: [...years].sort((a, b) => b - a), genres: [...genres].sort() };
}
