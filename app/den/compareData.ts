import "server-only";
import { pool } from "@/lib/db";
import { canView, getVisibleOwners, type VisibleOwner } from "@/lib/sharing";
import { getStatsData, type StatsData } from "@/app/stats/getStatsData";
import { computeOverlap, tasteMatch, bookKey, type Overlap, type Shelf, type ShelfBook, type TbrBook } from "./overlapMath";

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
    score: number | null;
    date_finished: string | null;
    dnf: boolean;
    reading: boolean;
  }>(
    `select b.user_id, b.book_id, b.title, b.author, b.cover_url, b.score::float8 as score,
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
      score: r.score,
      dateFinished: r.date_finished,
      dnf: r.dnf,
      reading: r.reading,
    });
  }
  return byUser;
}

async function getTbr(userId: string): Promise<TbrBook[]> {
  const { rows } = await pool.query<{ title: string; author: string | null; cover_url: string | null }>(
    `select title, author, cover_url from tbr where user_id = $1`,
    [userId]
  );
  return rows.map((r) => ({ title: r.title, author: r.author, coverUrl: r.cover_url }));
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

export type ComparePageData = {
  me: CompareSide;
  them: CompareSide & { handle: string };
  overlap: Overlap;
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

  const mine: Shelf = { books: shelves.get(viewer.id)!, tbr: myTbr };
  const theirs: Shelf = { books: shelves.get(other.userId)!, tbr: theirTbr };

  return {
    me: { name: viewer.displayName, data: myStats },
    them: { name: other.displayName, handle: other.handle, data: forViewer(theirStats, theirTbrVisible) },
    overlap: computeOverlap(mine, theirs, { theirReadingVisible: theirLibraryVisible }),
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
