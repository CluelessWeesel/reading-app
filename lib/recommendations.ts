import "server-only";
import { pool } from "@/lib/db";
import { getVisibleOwners } from "@/lib/sharing";
import { findSharedCover } from "@/lib/sharedCover";
import { resolveAuthorId } from "@/app/shared/resolveAuthorId";

// Recommendations (migration 0046). The privacy rule throughout: the sender
// never learns whether a recommendation was added or passed on. Their only
// signal is the activity feed's "recommended by" tag once the recipient
// starts or finishes the book -- and that only exists for accepted ones.

export type Recipient = {
  handle: string;
  displayName: string;
  alreadySent: boolean;
  // Only known when the recipient shares that section; null otherwise.
  onTheirTbr: boolean | null;
  alreadyRead: boolean | null;
};

export type ReceivedRec = {
  id: number;
  from: string;
  fromHandle: string;
  title: string;
  author: string | null;
  coverUrl: string | null;
  genre: string | null;
  pageCount: number | null;
  score: number | null;
  note: string | null;
  status: "pending" | "accepted" | "dismissed";
  sentOn: string;
  // Already on my TBR / already finished it -- shown on the tray card.
  onMyTbr: boolean;
  alreadyRead: boolean;
};

export type SentRec = { id: number; to: string; toHandle: string; title: string; author: string | null; coverUrl: string | null; note: string | null; sentOn: string };

// The Den's People list: everyone else who has switched any section on.
const LISTED = `exists (select 1 from profile_sharing ps where ps.user_id = p.user_id and ps.visible)`;

export async function getRecipients(viewerId: string, bookId: number): Promise<Recipient[] | null> {
  const { rows: book } = await pool.query<{ k: string }>(`select book_key(title, author) as k from books where book_id = $1 and user_id = $2`, [
    bookId,
    viewerId,
  ]);
  if (book.length === 0) return null;
  const key = book[0].k;

  const [people, tbrOwners, libraryOwners] = await Promise.all([
    pool.query<{ user_id: string; handle: string; display_name: string; already_sent: boolean; on_tbr: boolean; read: boolean }>(
      `select p.user_id, p.handle, p.display_name,
              exists (select 1 from recommendations r where r.from_user = $1 and r.to_user = p.user_id and r.book_key = $2) as already_sent,
              exists (select 1 from tbr t where t.user_id = p.user_id and book_key(t.title, t.author) = $2) as on_tbr,
              exists (select 1 from books b where b.user_id = p.user_id and (b.date_finished is not null or b.status = 'read')
                        and upper(coalesce(b.status, '')) <> 'DNF' and book_key(b.title, b.author) = $2) as read
       from profiles p
       where p.user_id <> $1 and ${LISTED}
       order by p.display_name`,
      [viewerId, key]
    ),
    getVisibleOwners(viewerId, "tbr"),
    getVisibleOwners(viewerId, "library"),
  ]);
  const seesTbr = new Set(tbrOwners.map((o) => o.userId));
  const seesLibrary = new Set(libraryOwners.map((o) => o.userId));
  return people.rows.map((r) => ({
    handle: r.handle,
    displayName: r.display_name,
    alreadySent: r.already_sent,
    onTheirTbr: seesTbr.has(r.user_id) ? r.on_tbr : null,
    alreadyRead: seesLibrary.has(r.user_id) ? r.read : null,
  }));
}

export class RecError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function sendRecommendation(
  fromUserId: string,
  { bookId, toHandle, note, includeScore }: { bookId: number; toHandle: string; note: string | null; includeScore: boolean }
): Promise<void> {
  const { rows: to } = await pool.query<{ user_id: string }>(`select p.user_id from profiles p where p.handle = $1 and ${LISTED}`, [toHandle]);
  if (to.length === 0 || to[0].user_id === fromUserId) throw new RecError("That person isn't on the People list.", 404);

  const { rowCount } = await pool.query(
    `insert into recommendations (from_user, to_user, book_key, title, author, cover_url, genre, subgenre, page_count, word_count, score, note)
     select $1, $2, book_key(b.title, b.author), b.title, b.author, b.cover_url, b.genre, b.subgenre, b.page_count, b.word_count,
            case when $5 then b.score end, $4
     from books b
     where b.book_id = $3 and b.user_id = $1
     on conflict on constraint recommendations_once do nothing`,
    [fromUserId, to[0].user_id, bookId, note, includeScore]
  );
  if (rowCount === 0) {
    const { rowCount: mine } = await pool.query(`select 1 from books where book_id = $1 and user_id = $2`, [bookId, fromUserId]);
    throw mine ? new RecError("You've already recommended this book to them.", 409) : new RecError("Book not found.", 404);
  }
}

export async function getReceived(userId: string): Promise<ReceivedRec[]> {
  const { rows } = await pool.query<ReceivedRec>(
    `select r.id::int as id, p.display_name as "from", p.handle as "fromHandle", r.title, r.author, r.cover_url as "coverUrl",
            r.genre, r.page_count as "pageCount", r.score::float8 as score, r.note, r.status,
            to_char(r.created_at, 'YYYY-MM-DD') as "sentOn",
            exists (select 1 from tbr t where t.user_id = r.to_user and book_key(t.title, t.author) = r.book_key) as "onMyTbr",
            exists (select 1 from books b where b.user_id = r.to_user and (b.date_finished is not null or b.status = 'read')
                      and upper(coalesce(b.status, '')) <> 'DNF' and book_key(b.title, b.author) = r.book_key) as "alreadyRead"
     from recommendations r
     join profiles p on p.user_id = r.from_user
     where r.to_user = $1
     order by (r.status = 'pending') desc, r.created_at desc`,
    [userId]
  );
  return rows;
}

export async function getSent(userId: string): Promise<SentRec[]> {
  const { rows } = await pool.query<SentRec>(
    `select r.id::int as id, p.display_name as "to", p.handle as "toHandle", r.title, r.author, r.cover_url as "coverUrl", r.note,
            to_char(r.created_at, 'YYYY-MM-DD') as "sentOn"
     from recommendations r
     join profiles p on p.user_id = r.to_user
     where r.from_user = $1
     order by r.created_at desc`,
    [userId]
  );
  return rows;
}

export async function pendingCount(userId: string): Promise<number> {
  const { rows } = await pool.query<{ n: number }>(`select count(*)::int as n from recommendations where to_user = $1 and status = 'pending'`, [userId]);
  return rows[0].n;
}

// Add to TBR: a new entry pre-filled from the recommendation, with the sender
// as its gateway -- unless it's already on the TBR (left as is) or already
// read (nothing to add). Either way it counts as accepted.
export async function acceptRecommendation(userId: string, id: number): Promise<"added" | "already-on-tbr" | "already-read"> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{
      book_key: string;
      title: string;
      author: string | null;
      cover_url: string | null;
      genre: string | null;
      subgenre: string | null;
      page_count: number | null;
      word_count: number | null;
      sender: string;
    }>(
      `select r.book_key, r.title, r.author, r.cover_url, r.genre, r.subgenre, r.page_count, r.word_count::float8 as word_count,
              p.display_name as sender
       from recommendations r join profiles p on p.user_id = r.from_user
       where r.id = $1 and r.to_user = $2 and r.status = 'pending'
       for update of r`,
      [id, userId]
    );
    const rec = rows[0];
    if (!rec) throw new RecError("Recommendation not found.", 404);

    let outcome: "added" | "already-on-tbr" | "already-read";
    const { rowCount: onTbr } = await client.query(`select 1 from tbr where user_id = $1 and book_key(title, author) = $2`, [userId, rec.book_key]);
    const { rowCount: read } = await client.query(
      `select 1 from books where user_id = $1 and (date_finished is not null or status = 'read') and upper(coalesce(status, '')) <> 'DNF' and book_key(title, author) = $2`,
      [userId, rec.book_key]
    );
    if (onTbr) outcome = "already-on-tbr";
    else if (read) outcome = "already-read";
    else {
      const authorId = await resolveAuthorId(client, rec.author);
      const cover = rec.cover_url ?? (await findSharedCover(client, rec.title, rec.author));
      // A genre the sender has that isn't in the shared list (shouldn't
      // happen, but genres is a foreign key) is left blank rather than failing.
      const { rowCount: genreOk } = rec.genre ? await client.query(`select 1 from genres where genre = $1`, [rec.genre]) : { rowCount: 0 };
      await client.query(
        `insert into tbr (user_id, title, author, author_id, genre, subgenre, page_count, word_count, cover_url, gateway_person, gateway_checked_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())`,
        [userId, rec.title, rec.author, authorId, genreOk ? rec.genre : null, rec.subgenre, rec.page_count, rec.word_count, cover, rec.sender]
      );
      outcome = "added";
    }
    await client.query(`update recommendations set status = 'accepted', responded_at = now() where id = $1`, [id]);
    await client.query("COMMIT");
    return outcome;
  } catch (err) {
    await client.query("ROLLBACK");
    // Same title already on the TBR under a different author spelling.
    if (err && typeof err === "object" && "code" in err && err.code === "23505") {
      throw new RecError("There's already a TBR entry with this title.", 409);
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function dismissRecommendation(userId: string, id: number): Promise<boolean> {
  const { rowCount } = await pool.query(
    `update recommendations set status = 'dismissed', responded_at = now() where id = $1 and to_user = $2 and status = 'pending'`,
    [id, userId]
  );
  return (rowCount ?? 0) > 0;
}
