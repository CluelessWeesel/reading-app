import "server-only";
import { pool } from "@/lib/db";

// Admin-side master covers (migration 0044). The one rule throughout: a
// master only ever fills a cover that is empty -- nobody's own choice is
// replaced, by setting a master or by changing one later.

export type MissingCoverGroup = {
  key: string;
  title: string;
  author: string;
  copies: number;
  readers: string[];
  // A cover this book could take right now: its master, else the best one
  // any account already has (same order as lib/sharedCover.ts).
  suggestion: string | null;
};

export type MasterCoverRow = { key: string; title: string; author: string; coverUrl: string };

// Every account's books and TBR entries, with the best available cover per
// book_key -- master first, then an admin's, then the most used.
const BEST_COVER_CTE = `
  best as (
    select distinct on (k) k, cover_url from (
      select book_key as k, cover_url, 0 as pri, 0 as adm, 0 as n from master_covers
      union all
      select book_key(c.title, c.author), c.cover_url, 1,
             case when bool_or(coalesce(p.is_admin, false)) then 0 else 1 end,
             -count(distinct c.user_id)
      from (
        select user_id, title, author, cover_url from books where cover_url is not null
        union all
        select user_id, title, author, cover_url from tbr where cover_url is not null
      ) c
      left join profiles p on p.user_id = c.user_id
      group by book_key(c.title, c.author), c.cover_url
    ) x
    order by k, pri, adm, n, cover_url
  )`;

export async function getMissingCovers(): Promise<{ groups: MissingCoverGroup[]; withoutAuthor: number }> {
  const [{ rows: groups }, { rows: noAuthor }] = await Promise.all([
    pool.query<MissingCoverGroup>(
      `with ${BEST_COVER_CTE},
       missing as (
         select user_id, title, author, book_key(title, author) as k from books where cover_url is null and nullif(trim(author), '') is not null
         union all
         select user_id, title, author, book_key(title, author) from tbr where cover_url is null and nullif(trim(author), '') is not null
       )
       select m.k as key, min(m.title) as title, min(m.author) as author,
              count(*)::int as copies, array_agg(distinct p.display_name) as readers,
              best.cover_url as suggestion
       from missing m
       join profiles p on p.user_id = m.user_id
       -- A join, not a per-row subquery: the CTE would be re-scanned for
       -- every group (25s with ~700 missing).
       left join best on best.k = m.k
       group by m.k, best.cover_url
       order by count(*) desc, min(m.title)`
    ),
    pool.query<{ n: number }>(
      `select (select count(*) from books where cover_url is null and nullif(trim(author), '') is null)
            + (select count(*) from tbr where cover_url is null and nullif(trim(author), '') is null) as n`
    ),
  ]);
  return { groups, withoutAuthor: Number(noAuthor[0].n) };
}

export async function getMasterCovers(): Promise<MasterCoverRow[]> {
  const { rows } = await pool.query<MasterCoverRow>(
    `select book_key as key, title, author, cover_url as "coverUrl" from master_covers order by title`
  );
  return rows;
}

// Sets (or replaces) a book's master and fills that book's empty covers on
// every account. Returns how many copies were filled.
export async function setMasterCover(title: string, author: string, coverUrl: string): Promise<{ key: string; filled: number }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ key: string }>(
      `insert into master_covers (book_key, title, author, cover_url) values (book_key($1, $2), $1, $2, $3)
       on conflict (book_key) do update set cover_url = excluded.cover_url, updated_at = now()
       returning book_key as key`,
      [title, author, coverUrl]
    );
    const key = rows[0].key;
    const books = await client.query(`update books set cover_url = $2 where cover_url is null and book_key(title, author) = $1`, [key, coverUrl]);
    const tbr = await client.query(`update tbr set cover_url = $2 where cover_url is null and book_key(title, author) = $1`, [key, coverUrl]);
    await client.query("COMMIT");
    return { key, filled: (books.rowCount ?? 0) + (tbr.rowCount ?? 0) };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Removes the default only -- covers already filled from it stay.
export async function removeMasterCover(key: string): Promise<boolean> {
  const { rowCount } = await pool.query(`delete from master_covers where book_key = $1`, [key]);
  return (rowCount ?? 0) > 0;
}

// Fills every empty cover that has a master or a cover on some account.
export async function fillAllEmptyCovers(): Promise<number> {
  const books = await pool.query(
    `with ${BEST_COVER_CTE}
     update books b set cover_url = best.cover_url from best
     where b.cover_url is null and nullif(trim(b.author), '') is not null and best.k = book_key(b.title, b.author)`
  );
  const tbr = await pool.query(
    `with ${BEST_COVER_CTE}
     update tbr t set cover_url = best.cover_url from best
     where t.cover_url is null and nullif(trim(t.author), '') is not null and best.k = book_key(t.title, t.author)`
  );
  return (books.rowCount ?? 0) + (tbr.rowCount ?? 0);
}
