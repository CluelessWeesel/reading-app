import { pool } from "@/lib/db";
import type { SeriesListName, SeriesRankedRow, SeriesTreeData, StatusFlag } from "./types";
import { SERIES_LIST_NAMES } from "./types";

// A book is tagged with the specific sub-series it belongs to (e.g. "The
// Hobbit" -> "Middle Earth" directly, but the LOTR trilogy -> "Lord of the
// Rings", a child of "Middle Earth" in the `series` table's parent_series
// hierarchy) -- so "Middle Earth"'s own count needs to include every
// descendant series' books too, not just books tagged with that exact name.
async function getSeriesChildrenMap(): Promise<Map<string, string[]>> {
  const { rows } = await pool.query<{ series: string; parent_series: string }>(
    `select series, parent_series from series where parent_series is not null`
  );
  const childrenOf = new Map<string, string[]>();
  for (const r of rows) {
    const list = childrenOf.get(r.parent_series) ?? [];
    list.push(r.series);
    childrenOf.set(r.parent_series, list);
  }
  return childrenOf;
}

// All descendants (children, grandchildren, ...), not just direct children
// -- e.g. Cosmere -> Mistborn -> Mistborn Era 1/2 is a real 2-level chain in
// the live data. Visited-set guards against a cycle, since parent_series has
// no DB constraint preventing one.
function descendantsOf(name: string, childrenOf: Map<string, string[]>): string[] {
  const result: string[] = [];
  const visited = new Set<string>([name]);
  const stack = [...(childrenOf.get(name) ?? [])];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (visited.has(next)) continue;
    visited.add(next);
    result.push(next);
    stack.push(...(childrenOf.get(next) ?? []));
  }
  return result;
}

type SeriesStats = { books_read: number; score_sum: number; score_count: number };

// One series row per series AND read: "ACOTAR" counts each book's first
// tracked read, "ACOTAR — read #2" the books read a second time, and so on
// (book_passes(), migration 0057).
const passKey = (series: string, readNumber: number) => `${series}\u0000${readNumber}`;

// Per-name, per-read stats for every series a book is tagged with -- kept as
// sum/count (not a pre-averaged value) so a rollup across a family of
// series names can be combined into one correct weighted average rather
// than an average-of-averages.
async function getAllSeriesBookStats(userId: string): Promise<Map<string, SeriesStats>> {
  const { rows } = await pool.query<{ series: string; pass: number; books_read: number; score_count: number; score_sum: number }>(
    `select series, pass,
            count(*) filter (where status is distinct from 'reading')::int as books_read,
            count(score) filter (where status is distinct from 'reading')::int as score_count,
            coalesce(sum(score) filter (where status is distinct from 'reading'), 0)::float8 as score_sum
     from book_passes($1)
     where series is not null
     group by series, pass`,
    [userId]
  );
  return new Map(
    rows.map((r) => [passKey(r.series, r.pass), { books_read: r.books_read, score_sum: r.score_sum, score_count: r.score_count }])
  );
}

// Which series belong on each list, from the shared family tree:
// - Series: every series the reader has read from, plus every series above
//   one in the tree (Dune via Dune Trilogy) -- a parent's stats already
//   include its sub-series' books.
// - Main: top-level series only (nothing above it).
// - Sub: the lowest level only (nothing under it).
// A stand-alone series is top and bottom at once, so it's on all three.
function belongsOn(listName: SeriesListName, series: string, hasParent: Set<string>, hasChildren: Set<string>): boolean {
  if (listName === SERIES_LIST_NAMES[1]) return !hasParent.has(series);
  if (listName === SERIES_LIST_NAMES[2]) return !hasChildren.has(series);
  return true;
}

// Brings one of the reader's lists in line with those rules on every load,
// so a change to the tree (or a new series) moves series on and off by
// itself: anything that now belongs is added at the bottom as Not Complete;
// anything that no longer belongs comes off. Hidden rows follow the same
// rules (and stay hidden while they belong).
async function syncListMembership(userId: string, listName: SeriesListName): Promise<void> {
  const [{ rows: links }, { rows: own }, { rows: onList }] = await Promise.all([
    pool.query<{ series: string; parent: string }>(
      `select series, parent_series as parent from series where coalesce(trim(parent_series), '') <> ''`
    ),
    pool.query<{ series: string; pass: number }>(
      `select distinct series, pass from book_passes($1) where coalesce(trim(series), '') <> ''`,
      [userId]
    ),
    pool.query<{ series: string; read_number: number }>(
      `select series, read_number from series_rankings where user_id = $1 and list_name = $2`,
      [userId, listName]
    ),
  ]);
  const parentOf = new Map(links.map((l) => [l.series, l.parent]));
  const hasParent = new Set(parentOf.keys());
  const hasChildren = new Set(links.map((l) => l.parent));

  // Every (series, read) the reader has, plus the same read of every series
  // above it in the tree.
  const read = new Map<string, { series: string; readNumber: number }>();
  for (const { series, pass } of own) {
    let cur: string | undefined = series;
    while (cur && !read.has(passKey(cur, pass))) {
      read.set(passKey(cur, pass), { series: cur, readNumber: pass });
      cur = parentOf.get(cur);
    }
  }
  const belongs = new Map([...read].filter(([, r]) => belongsOn(listName, r.series, hasParent, hasChildren)));
  const current = new Set(onList.map((r) => passKey(r.series, r.read_number)));
  const toAdd = [...belongs]
    .filter(([k]) => !current.has(k))
    .map(([, r]) => r)
    .sort((a, b) => a.series.localeCompare(b.series) || a.readNumber - b.readNumber);
  const toRemove = onList.filter((r) => !belongs.has(passKey(r.series, r.read_number)));
  if (toAdd.length === 0 && toRemove.length === 0) return;

  if (toRemove.length > 0) {
    await pool.query(
      `delete from series_rankings r using unnest($3::text[], $4::int[]) as x(series, read_number)
       where r.user_id = $1 and r.list_name = $2 and r.series = x.series and r.read_number = x.read_number`,
      [userId, listName, toRemove.map((r) => r.series), toRemove.map((r) => r.read_number)]
    );
  }
  if (toAdd.length > 0) {
    await pool.query(
      `insert into series_rankings (user_id, list_name, rank, series, read_number, status_flag)
       select $1, $2,
              (select coalesce(max(rank), 0) from series_rankings where user_id = $1 and list_name = $2) + n.ord,
              n.series, n.read_number, 'Not Complete'
       from unnest($3::text[], $4::int[]) with ordinality as n(series, read_number, ord)
       where not exists (select 1 from series_rankings r where r.user_id = $1 and r.list_name = $2
                         and r.series = n.series and r.read_number = n.read_number)`,
      [userId, listName, toAdd.map((r) => r.series), toAdd.map((r) => r.readNumber)]
    );
  }
}

// "Books read" excludes in-progress reads, matching the convention already
// used for library counts (app/library/page.tsx).
export async function getSeriesRankingsData(userId: string, listName: SeriesListName): Promise<SeriesRankedRow[]> {
  await syncListMembership(userId, listName);
  // Hidden rows always sit after the ranked ones, so the ranked rows stay
  // numbered 1..n (what reordering by position relies on): a series just
  // hidden drops to the bottom, one shown again or newly added lands last.
  await pool.query(
    `update series_rankings r set rank = n.rn
     from (select id, row_number() over (order by hidden, rank) as rn
           from series_rankings where user_id = $1 and list_name = $2) n
     where r.id = n.id and r.rank <> n.rn`,
    [userId, listName]
  );

  const { rows } = await pool.query<{ rank: number; series: string; read_number: number; status_flag: StatusFlag; hidden: boolean }>(
    `select rank, series, read_number, status_flag, hidden from series_rankings where user_id = $2 and list_name = $1 order by rank asc`,
    [listName, userId]
  );
  if (rows.length === 0) return [];

  const [childrenOf, statsByName] = await Promise.all([getSeriesChildrenMap(), getAllSeriesBookStats(userId)]);

  return rows.map((r) => {
    const family = [r.series, ...descendantsOf(r.series, childrenOf)];
    let booksRead = 0;
    let scoreSum = 0;
    let scoreCount = 0;
    for (const name of family) {
      const s = statsByName.get(passKey(name, r.read_number));
      if (!s) continue;
      booksRead += s.books_read;
      scoreSum += s.score_sum;
      scoreCount += s.score_count;
    }
    return {
      rank: r.rank,
      series: r.series,
      read_number: r.read_number,
      status_flag: r.status_flag,
      books_read: booksRead,
      avg_score: scoreCount > 0 ? scoreSum / scoreCount : null,
      hidden: r.hidden,
    };
  });
}

// The family tree as this reader sees it: whole families (a top series and
// everything under it) where they've read or are reading a book in any
// series of the family -- the shared tree's other branches aren't theirs.
export async function getSeriesTreeData(userId: string): Promise<SeriesTreeData> {
  const [{ rows: links }, { rows: own }] = await Promise.all([
    pool.query<{ series: string; parent: string; locked: boolean }>(
      `select series, parent_series as parent, locked from series where coalesce(trim(parent_series), '') <> '' order by series`
    ),
    pool.query<{ series: string }>(
      `select distinct series from books where user_id = $1 and coalesce(trim(series), '') <> '' order by series`,
      [userId]
    ),
  ]);
  const parentOf = new Map(links.map((l) => [l.series, l.parent]));
  function familyRoot(name: string): string {
    let cur = name;
    const seen = new Set<string>();
    while (parentOf.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = parentOf.get(cur)!;
    }
    return cur;
  }
  const ownNames = own.map((r) => r.series);
  const myRoots = new Set(ownNames.map(familyRoot));
  const visible = links.filter((l) => myRoots.has(familyRoot(l.series)));
  const options = [...new Set([...ownNames, ...visible.flatMap((l) => [l.series, l.parent])])].sort((a, b) =>
    a.localeCompare(b)
  );
  return { links: visible, options };
}
