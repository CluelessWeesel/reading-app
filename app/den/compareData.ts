import "server-only";
import { pool } from "@/lib/db";
import { canView, getVisibleOwners, type VisibleOwner } from "@/lib/sharing";
import { getStatsData, type StatsData } from "@/app/stats/getStatsData";
import { computeOverlap, tasteMatch, bookKey, type Shelf, type ShelfBook, type TbrBook, type TasteMatch } from "./overlapMath";

// The Den's Compare tab: you against anyone who shares their Stats. Stats
// already exposes their finished books, so the overlap's "both read" parts
// ride on that; the TBR-based parts also need their TBR shared, and
// "reading together" their Library.

async function getShelfBooks(userIds: string[]): Promise<Map<string, ShelfBook[]>> {
  const { rows } = await pool.query<{
    user_id: string;
    book_id: number;
    title: string;
    author: string | null;
    cover_url: string | null;
    genre: string | null;
    score: number | null;
    date_finished: string | null;
    dnf: boolean;
    reading: boolean;
  }>(
    `select b.user_id, b.book_id, b.title, b.author, b.cover_url, b.genre, b.score::float8 as score,
            to_char(b.date_finished, 'YYYY-MM-DD') as date_finished,
            upper(coalesce(b.status, '')) = 'DNF' as dnf,
            exists (select 1 from current_books cb where cb.book_id = b.book_id and cb.user_id = b.user_id) as reading
     from books b
     where b.user_id = any($1::uuid[])
     order by b.date_finished asc nulls first, b.book_id asc`,
    [userIds]
  );
  const byUser = new Map<string, ShelfBook[]>(userIds.map((id) => [id, []]));
  for (const r of rows) {
    byUser.get(r.user_id)!.push({
      bookId: r.book_id,
      title: r.title,
      author: r.author,
      coverUrl: r.cover_url,
      genre: r.genre,
      score: r.score,
      dateFinished: r.date_finished,
      dnf: r.dnf,
      reading: r.reading,
    });
  }
  return byUser;
}

async function getTbr(userId: string): Promise<TbrBook[]> {
  const { rows } = await pool.query<{ title: string; author: string | null; cover_url: string | null; genre: string | null }>(
    `select title, author, cover_url, genre from tbr where user_id = $1`,
    [userId]
  );
  return rows.map((r) => ({ title: r.title, author: r.author, coverUrl: r.cover_url, genre: r.genre }));
}

// Books with no cover of their own borrow the master cover, or one from any
// account with the same book -- the rule lib/sharedCover.ts applies when a
// book is added,
// here filling gaps in what's already there (e.g. "Steal from their shelf"
// for a book they never gave a cover).
async function fillCovers(shelves: Shelf[]): Promise<Shelf[]> {
  const missing = new Set<string>();
  for (const sh of shelves) for (const b of [...sh.books, ...(sh.tbr ?? [])]) if (!b.coverUrl) missing.add(bookKey(b.title, b.author));
  if (missing.size === 0) return shelves;
  // Master covers first, then whatever any account has.
  const { rows } = await pool.query<{ k: string; cover_url: string }>(
    `select book_key as k, cover_url, 0 as pri from master_covers
     union all
     select book_key(title, author), cover_url, 1 from books where cover_url is not null
     union all
     select book_key(title, author), cover_url, 1 from tbr where cover_url is not null
     order by pri`
  );
  const covers = new Map<string, string>();
  for (const r of rows) if (missing.has(r.k) && !covers.has(r.k)) covers.set(r.k, r.cover_url);
  const fill = <T extends { title: string; author: string | null; coverUrl: string | null }>(b: T): T =>
    b.coverUrl ? b : { ...b, coverUrl: covers.get(bookKey(b.title, b.author)) ?? null };
  return shelves.map((sh) => ({ ...sh, books: sh.books.map(fill), tbr: sh.tbr?.map(fill) ?? null }));
}

// Their review text never leaves the server -- stats only check whether a
// review exists (records' "The Ghost"), so a placeholder keeps that intact.
// Their TBR titles only travel if their TBR is shared.
function forViewer(data: StatsData, tbrVisible: boolean): StatsData {
  return {
    ...data,
    books: data.books.map((b) => ({ ...b, review: b.review?.trim() ? "(private)" : null })),
    tbrEntries: tbrVisible ? data.tbrEntries : [],
  };
}

export type CompareSide = { name: string; data: StatsData };

// The shelves go to the page whole, so the shared shelf can re-run the
// overlap as its filters change; match is the unfiltered taste match for
// the hero.
export type ComparePageData = {
  me: CompareSide;
  them: CompareSide & { handle: string };
  mine: Shelf;
  theirs: Shelf;
  match: TasteMatch | null;
};

export async function getCompareData(
  viewer: { id: string; displayName: string },
  other: { userId: string; handle: string; displayName: string }
): Promise<ComparePageData> {
  const [myStats, theirStats, shelves, myTbr, theirTbrVisible, theirLibraryVisible] = await Promise.all([
    getStatsData(viewer.id),
    getStatsData(other.userId),
    getShelfBooks([viewer.id, other.userId]),
    getTbr(viewer.id),
    canView(viewer.id, other.userId, "tbr"),
    canView(viewer.id, other.userId, "library"),
  ]);
  const theirTbr = theirTbrVisible ? await getTbr(other.userId) : null;

  const unfilledMine: Shelf = { books: shelves.get(viewer.id)!, tbr: myTbr, readingVisible: true };
  // What they're reading and what they gave up on are Library things --
  // without it, neither leaves the server.
  const theirBooks = shelves.get(other.userId)!;
  const unfilledTheirs: Shelf = {
    books: theirLibraryVisible ? theirBooks : theirBooks.filter((b) => !b.dnf).map((b) => ({ ...b, reading: false })),
    tbr: theirTbr,
    readingVisible: theirLibraryVisible,
  };
  const [mine, theirs] = await fillCovers([unfilledMine, unfilledTheirs]);

  return {
    me: { name: viewer.displayName, data: myStats },
    them: { name: other.displayName, handle: other.handle, data: forViewer(theirStats, theirTbrVisible) },
    mine,
    theirs,
    match: computeOverlap(mine, theirs).tasteMatch,
  };
}

// For the Compare index: each person sharing Stats, with a quick "books in
// common / taste match" teaser.
export type CompareCandidate = VisibleOwner & { inCommon: number; match: number | null; theirBooks: number };

export async function getCompareCandidates(viewerId: string): Promise<CompareCandidate[]> {
  const others = (await getVisibleOwners(viewerId, "stats")).filter((o) => !o.isMe);
  if (others.length === 0) return [];
  const shelves = await getShelfBooks([viewerId, ...others.map((o) => o.userId)]);
  const read = (books: ShelfBook[]) =>
    new Map(books.filter((b) => b.dateFinished != null && !b.dnf).map((b) => [bookKey(b.title, b.author), b]));
  const mine = read(shelves.get(viewerId)!);

  return others.map((o) => {
    const theirs = read(shelves.get(o.userId)!);
    const pairs: { a: number; b: number }[] = [];
    let inCommon = 0;
    for (const [k, m] of mine) {
      const t = theirs.get(k);
      if (!t) continue;
      inCommon++;
      if (m.score != null && t.score != null) pairs.push({ a: m.score, b: t.score });
    }
    return { ...o, inCommon, match: tasteMatch(pairs)?.percent ?? null, theirBooks: theirs.size };
  });
}
