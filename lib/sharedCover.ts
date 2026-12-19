import type { Pool, PoolClient } from "pg";

// Title as compared across accounts: lowercased, a trailing "(Series, #1)"
// dropped (Goodreads adds those), a leading "the" optional, punctuation and
// spaces ignored -- so "The Hunger Games (The Hunger Games, #1)" and
// "hunger games" match.
const NORMALIZED_TITLE = (col: string) =>
  `regexp_replace(regexp_replace(regexp_replace(lower(${col}), '\\s*\\([^)]*\\)\\s*$', ''), '^the\\s+', ''), '[^a-z0-9]+', '', 'g')`;

// A cover someone already picked for the same book (same title and author,
// on anyone's shelf or TBR), for a book being added without one. Covers are
// copied, not linked: each account keeps its own cover_url and can change it
// without affecting anyone else. Ties go to an admin's cover (the owner's
// shelf is the most curated), then to the cover the most accounts use.
// Needs an author -- a bare title is too loose to match on.
export async function findSharedCover(
  client: Pool | PoolClient,
  title: string | null,
  author: string | null
): Promise<string | null> {
  if (!title?.trim() || !author?.trim()) return null;
  const { rows } = await client.query<{ cover_url: string }>(
    `with candidates as (
       select user_id, cover_url, title, author from books where cover_url is not null
       union all
       select user_id, cover_url, title, author from tbr where cover_url is not null
     )
     select c.cover_url
     from candidates c
     left join profiles p on p.user_id = c.user_id
     where ${NORMALIZED_TITLE("c.title")} = ${NORMALIZED_TITLE("$1")}
       and lower(trim(c.author)) = lower(trim($2))
     group by c.cover_url
     order by bool_or(coalesce(p.is_admin, false)) desc, count(distinct c.user_id) desc, c.cover_url
     limit 1`,
    [title, author]
  );
  return rows[0]?.cover_url ?? null;
}
