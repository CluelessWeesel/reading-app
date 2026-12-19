import "server-only";
import { pool } from "@/lib/db";
import { getVisibleOwners, type VisibleOwner } from "@/lib/sharing";
import { percentComplete } from "@/app/home/homeMath";
import { daysBetweenInclusive } from "@/app/shared/isoDate";

// The Den shows what's on people's shelves, so it follows Library sharing:
// you plus everyone whose Library you can see.

export type ActivityKind = "started" | "finished" | "dnf";

export type ActivityEvent = {
  kind: ActivityKind;
  date: string;
  bookId: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  // Finishes only -- a start or DNF has no rating to show.
  score: number | null;
  // Finishes only, and only when the reader shared it.
  review: string | null;
  // Starts and finishes of a book someone recommended (and the reader
  // added) -- the sender's only signal, so dismissed ones never show.
  recommendedBy: { name: string; isMe: boolean } | null;
  person: VisibleOwner;
};

export type ReadingNowBook = {
  bookId: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  percent: number;
  // Day N of reading it (day 1 = the start date), null without a start date.
  day: number | null;
  person: VisibleOwner;
};

export async function getActivity(
  viewerId: string,
  today: string,
  { limit, kind = null, meOnly = false, othersOnly = false }: { limit: number; kind?: ActivityKind | null; meOnly?: boolean; othersOnly?: boolean }
): Promise<ActivityEvent[]> {
  const owners = (await getVisibleOwners(viewerId, "library")).filter((o) => (meOnly ? o.isMe : othersOnly ? !o.isMe : true));
  if (owners.length === 0) return [];
  const byId = new Map(owners.map((o) => [o.userId, o]));

  // One row per event: a book contributes its start, its finish (unless it
  // was DNF'd -- a DNF's date_finished isn't a finish) and its DNF day.
  // Same-day events list finishes first, then DNFs, then starts.
  const { rows } = await pool.query<{
    kind: ActivityKind;
    date: string;
    book_id: number;
    user_id: string;
    title: string;
    author: string | null;
    cover_url: string | null;
    score: number | null;
    review: string | null;
    recommended_by: string | null;
    recommended_by_id: string | null;
  }>(
    `select e.kind, to_char(e.on_date, 'YYYY-MM-DD') as date, b.book_id, b.user_id, b.title, b.author, b.cover_url,
            case when e.kind = 'finished' then b.score::float8 end as score,
            case when e.kind = 'finished' and b.review_shared then nullif(trim(b.review), '') end as review,
            rec.display_name as recommended_by, rec.from_user as recommended_by_id
     from books b
     cross join lateral (values
       ('started', b.date_started),
       ('finished', case when upper(coalesce(b.status, '')) <> 'DNF' then b.date_finished end),
       ('dnf', b.dnf_on)
     ) as e(kind, on_date)
     left join lateral (
       select p.display_name, r.from_user from recommendations r join profiles p on p.user_id = r.from_user
       where e.kind in ('started', 'finished') and r.to_user = b.user_id and r.status = 'accepted'
         and r.book_key = book_key(b.title, b.author) and e.on_date >= r.created_at::date
       order by r.created_at limit 1
     ) rec on true
     where b.user_id = any($1::uuid[])
       and e.on_date is not null and e.on_date <= $2::date
       and ($3::text is null or e.kind = $3)
     order by e.on_date desc, case e.kind when 'finished' then 0 when 'dnf' then 1 else 2 end, b.book_id desc
     limit $4`,
    [owners.map((o) => o.userId), today, kind, limit]
  );
  return rows.map((r) => ({
    kind: r.kind,
    date: r.date,
    bookId: r.book_id,
    title: r.title,
    author: r.author,
    coverUrl: r.cover_url,
    score: r.score,
    review: r.review,
    recommendedBy: r.recommended_by ? { name: r.recommended_by, isMe: r.recommended_by_id === viewerId } : null,
    person: byId.get(r.user_id)!,
  }));
}

export async function getReadingNow(viewerId: string, today: string, { othersOnly = false } = {}): Promise<ReadingNowBook[]> {
  const owners = (await getVisibleOwners(viewerId, "library")).filter((o) => !othersOnly || !o.isMe);
  if (owners.length === 0) return [];
  const byId = new Map(owners.map((o) => [o.userId, o]));

  const { rows } = await pool.query<{
    book_id: number;
    user_id: string;
    title: string;
    author: string | null;
    cover_url: string | null;
    format_type: string | null;
    page_count: number | null;
    position: number;
    date_started: string | null;
  }>(
    `select b.book_id, b.user_id, b.title, b.author, b.cover_url, b.format_type, b.page_count,
            cb.position::float8 as position, to_char(b.date_started, 'YYYY-MM-DD') as date_started
     from current_books cb
     join books b on b.book_id = cb.book_id and b.user_id = cb.user_id
     where cb.user_id = any($1::uuid[])
     order by cb.id asc`,
    [owners.map((o) => o.userId)]
  );
  const books = rows.map((b) => ({
    bookId: b.book_id,
    title: b.title,
    author: b.author,
    coverUrl: b.cover_url,
    percent: percentComplete(b.position, b.format_type === "audio" ? 100 : b.page_count),
    day: b.date_started && b.date_started <= today ? daysBetweenInclusive(b.date_started, today) : null,
    person: byId.get(b.user_id)!,
  }));
  // Others first (alphabetical), you last.
  const order = new Map(owners.map((o, i) => [o.userId, (o.isMe ? owners.length : 0) + i]));
  return books.sort((a, b) => order.get(a.person.userId)! - order.get(b.person.userId)!);
}
