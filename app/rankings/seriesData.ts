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

// Per-name stats for every series a book is tagged with -- kept as
// sum/count (not a pre-averaged value) so a rollup across a family of
// series names can be combined into one correct weighted average rather
// than an average-of-averages.
async function getAllSeriesBookStats(userId: string): Promise<Map<string, SeriesStats>> {
  const { rows } = await pool.query<{ series: string; books_read: number; score_count: number; score_sum: number }>(
    `select series,
            count(*) filter (where status is distinct from 'reading')::int as books_read,
            count(score) filter (where status is distinct from 'reading')::int as score_count,
            coalesce(sum(score) filter (where status is distinct from 'reading'), 0)::float8 as score_sum
     from books
     where user_id = $1 and series is not null
     group by series`,
    [userId]
  );
  return new Map(rows.map((r) => [r.series, { books_read: r.books_read, score_sum: r.score_sum, score_count: r.score_count }]));
}

// Series that should never be added automatically, in any list.
const IGNORED_SERIES = ["Westeros"];

// Adds a row to this list for every series in the reader's own books that
// isn't on it yet (new rows go at the bottom as Not Complete):
// - Series and Main: top-level series only -- a series under a parent in
//   the family tree is left out.
// - Sub: the sub-series -- a series under a parent is IN (City Watch under
//   Discworld), and a series that is itself a parent of others is left out,
//   since those belong in Main.
async function addMissingSeries(userId: string, listName: SeriesListName): Promise<void> {
  const isSubList = listName === SERIES_LIST_NAMES[2];
  await pool.query(
    `insert into series_rankings (user_id, list_name, rank, series, status_flag)
     select $4::uuid,
            $1::text,
            (select coalesce(max(rank), 0) from series_rankings where user_id = $4::uuid and list_name = $1::text)
              + row_number() over (order by s.series),
            s.series,
            'Not Complete'
     from (
       select distinct series from books
       where user_id = $4::uuid and series is not null and trim(series) <> ''
     ) s
     where not exists (
             select 1 from series_rankings r
             where r.user_id = $4::uuid and r.list_name = $1::text and r.series = s.series
           )
       and ($2::boolean or not exists (
             select 1 from series p
             where p.series = s.series
               and coalesce(trim(p.parent_series), '') <> ''
           ))
       and s.series <> all($3::text[])
       and ($2::boolean = false or not exists (
             select 1 from series c where c.parent_series = s.series
           ))`,
    [listName, isSubList, IGNORED_SERIES, userId]
  );
}

// "Books read" excludes in-progress reads, matching the convention already
// used for library counts (app/library/page.tsx).
export async function getSeriesRankingsData(userId: string, listName: SeriesListName): Promise<SeriesRankedRow[]> {
  await addMissingSeries(userId, listName);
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

  const { rows } = await pool.query<{ rank: number; series: string; status_flag: StatusFlag; hidden: boolean }>(
    `select rank, series, status_flag, hidden from series_rankings where user_id = $2 and list_name = $1 order by rank asc`,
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
      const s = statsByName.get(name);
      if (!s) continue;
      booksRead += s.books_read;
      scoreSum += s.score_sum;
      scoreCount += s.score_count;
    }
    return {
      rank: r.rank,
      series: r.series,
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
