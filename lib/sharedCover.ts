import type { Pool, PoolClient } from "pg";

// A cover for a book being added without one. The admin's master cover for
// that book wins (master_covers, set on /admin/covers); failing that, a
// cover someone already picked for the same book on any shelf or TBR --
// ties going to an admin's, then to the cover the most accounts use.
// "The same book" is book_key() (migration 0044): title + author,
// normalised. Covers are copied, not linked: each account keeps its own
// cover_url and can change it without affecting anyone else. Needs an
// author -- a bare title is too loose to match on.
export async function findSharedCover(
  client: Pool | PoolClient,
  title: string | null,
  author: string | null
): Promise<string | null> {
  if (!title?.trim() || !author?.trim()) return null;
  const { rows } = await client.query<{ cover_url: string }>(
    `with key as (select book_key($1, $2) as k),
     candidates as (
       select user_id, cover_url from books where cover_url is not null and book_key(title, author) = (select k from key)
       union all
       select user_id, cover_url from tbr where cover_url is not null and book_key(title, author) = (select k from key)
     )
     select cover_url from (
       select cover_url, 0 as pri from master_covers where book_key = (select k from key)
       union all
       (select c.cover_url, 1
        from candidates c
        left join profiles p on p.user_id = c.user_id
        group by c.cover_url
        order by bool_or(coalesce(p.is_admin, false)) desc, count(distinct c.user_id) desc, c.cover_url
        limit 1)
     ) picked
     order by pri
     limit 1`,
    [title, author]
  );
  return rows[0]?.cover_url ?? null;
}
