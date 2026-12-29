import "server-only";
import { pool } from "@/lib/db";
import type { Book } from "../shared/bookTypes";

async function getBooks(userId: string): Promise<Book[]> {
  const { rows } = await pool.query<Book>(
    `select b.book_id, b.title, b.author, b.author_id::int as author_id, b.series, b.genre, b.subgenre, b.year_read,
            b.year_released, b.format_raw, b.format_type, b.page_count, b.narrator,
            b.reread, b.read_number, b.read_number_set, b.isbn, b.audio_minutes, b.status, b.cover_url, b.review, b.review_shared, b.legacy_notes, b.indie,
            b.series_number::float8 as series_number,
            b.score::float8 as score,
            b.word_count::float8 as word_count,
            b.predicted_score::float8 as predicted_score,
            b.predicted_margin::float8 as predicted_margin,
            to_char(b.date_started, 'YYYY-MM-DD') as date_started,
            to_char(b.date_finished, 'YYYY-MM-DD') as date_finished,
            b.gateway_book_id, b.gateway_person, b.gateway_source, b.gateway_note,
            to_char(b.gateway_checked_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as gateway_checked_at,
            gb.title as gateway_book_title, gb.author as gateway_book_author, gb.cover_url as gateway_book_cover_url
     from books b
     left join books gb on gb.book_id = b.gateway_book_id and gb.user_id = b.user_id
     where b.user_id = $1 and b.status is distinct from 'reading'
     order by b.title asc`,
    [userId]
  );
  return rows;
}

async function getGenres(): Promise<string[]> {
  const { rows } = await pool.query<{ genre: string }>(
    `select genre from genres order by genre asc`
  );
  return rows.map((r) => r.genre);
}

// Subgenre is free text (no dedicated table like genre has), so its
// suggestion list is every distinct value already in use across both books
// and the TBR, not just the ones on the books currently loaded here.
async function getSubgenres(userId: string): Promise<string[]> {
  const { rows } = await pool.query<{ subgenre: string }>(
    `select distinct subgenre from (
       select subgenre from books where user_id = $1 and subgenre is not null
       union
       select subgenre from tbr where user_id = $1 and subgenre is not null
     ) s order by subgenre asc`,
    [userId]
  );
  return rows.map((r) => r.subgenre);
}

// Everything the Library view needs for one reader -- the signed-in user on
// /library, or a shared library's owner on /u/<handle>/library.
export async function getLibraryData(userId: string): Promise<{ books: Book[]; allGenres: string[]; allSubgenres: string[] }> {
  const [books, allGenres, allSubgenres] = await Promise.all([getBooks(userId), getGenres(), getSubgenres(userId)]);
  return { books, allGenres, allSubgenres };
}
