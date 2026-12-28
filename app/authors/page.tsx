import { pool } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { getDefaultView } from "@/lib/defaultViews";
import { AuthorsView } from "./AuthorsView";
import type { AuthorSummary } from "./types";

export const dynamic = "force-dynamic";

// Authors are shared across accounts, but this list (and its stats) only
// covers the authors of the signed-in user's own finished books.
async function getAuthors(userId: string): Promise<AuthorSummary[]> {
  const { rows } = await pool.query<AuthorSummary>(
    `select a.id::int as id, a.name, a.photo_url,
            count(b.book_id)::int as "booksCount",
            coalesce(sum(b.page_count), 0)::int as "totalPages",
            coalesce(sum(b.word_count), 0)::float8 as "totalWords",
            avg(b.score)::float8 as "avgScore",
            to_char(max(b.date_finished), 'YYYY-MM-DD') as "mostRecentFinish",
            coalesce(array_agg(distinct b.genre) filter (where b.genre is not null), '{}') as "genres",
            exists (select 1 from tbr t where t.author_id = a.id and t.user_id = $1) as "hasQueued"
     from authors a
     left join books b on b.author_id = a.id and b.user_id = $1 and (b.date_finished is not null or b.status = 'read')
     group by a.id, a.name, a.photo_url
     having count(b.book_id) > 0
     order by a.name asc`,
    [userId]
  );
  return rows;
}

export default async function AuthorsPage() {
  const userId = await requireUserId();
  const [authors, initialView] = await Promise.all([getAuthors(userId), getDefaultView(userId, "authors")]);
  return <AuthorsView authors={authors} initialView={initialView} />;
}
