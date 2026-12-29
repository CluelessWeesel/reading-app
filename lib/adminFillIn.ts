import "server-only";
import { pool } from "@/lib/db";
import { setMasterCover } from "@/lib/masterCovers";
import type { SubgenreUse } from "@/app/shared/SubgenreInput";

// Admin "Fill in books" (/admin/covers): every book on any account with a
// gap -- cover, genre, subgenre, series number, year, pages, words, dates,
// format or an audiobook's narrator -- filled in on
// the reader's behalf. Book-wide details once per book, each reader's own
// dates and format per copy. Books are matched across accounts by
// book_key(title, author), like master covers.

export type FillInCopy = {
  kind: "book" | "tbr";
  id: number;
  who: string;
  reading: boolean;
  dateStarted: string | null;
  dateFinished: string | null;
  formatType: string | null;
  formatRaw: string | null;
  narrator: string | null;
};

export type FillInGroup = {
  key: string;
  title: string;
  author: string;
  coverUrl: string | null;
  genre: string | null;
  subgenre: string | null;
  series: string | null;
  seriesNumber: number | null;
  yearReleased: number | null;
  pageCount: number | null;
  wordCount: number | null;
  copies: FillInCopy[];
  missing: {
    cover: boolean;
    genre: boolean;
    subgenre: boolean;
    seriesNumber: boolean;
    year: boolean;
    pages: boolean;
    words: boolean;
    format: boolean;
    dates: boolean;
    narrator: boolean;
  };
};

export type FillInOptions = { genres: string[]; subgenres: SubgenreUse[]; formatRaws: string[]; series: string[]; narrators: string[] };

type CopyRow = {
  kind: "book" | "tbr";
  id: number;
  who: string;
  k: string;
  title: string;
  author: string;
  cover_url: string | null;
  genre: string | null;
  subgenre: string | null;
  series: string | null;
  series_number: number | null;
  page_count: number | null;
  word_count: number | null;
  status: string | null;
  date_started: string | null;
  date_finished: string | null;
  format_type: string | null;
  format_raw: string | null;
  year_released: number | null;
  narrator: string | null;
};

// Every book with anything missing, with all its copies (so the pop-up shows
// everyone who has it, filled in or not).
export async function getFillInGroups(): Promise<FillInGroup[]> {
  const { rows } = await pool.query<CopyRow>(
    `select 'book' as kind, b.book_id as id, p.display_name as who, book_key(b.title, b.author) as k, b.title, b.author,
            b.cover_url, b.genre, b.subgenre, b.series, b.series_number::float8 as series_number, b.page_count, b.word_count, b.status,
            to_char(b.date_started, 'YYYY-MM-DD') as date_started, to_char(b.date_finished, 'YYYY-MM-DD') as date_finished,
            b.format_type, b.format_raw, b.year_released, b.narrator
     from books b join profiles p on p.user_id = b.user_id
     where nullif(trim(b.author), '') is not null and upper(coalesce(b.status, '')) <> 'DNF'
     union all
     select 'tbr', t.id::int, p.display_name, book_key(t.title, t.author), t.title, t.author,
            t.cover_url, t.genre, t.subgenre, null, null, t.page_count, t.word_count, null, null, null, null, null, null, null
     from tbr t join profiles p on p.user_id = t.user_id
     where nullif(trim(t.author), '') is not null
     order by 6, 3`
  );

  const byKey = new Map<string, CopyRow[]>();
  for (const r of rows) byKey.set(r.k, [...(byKey.get(r.k) ?? []), r]);

  const groups: FillInGroup[] = [];
  for (const [key, copies] of byKey) {
    const books = copies.filter((c) => c.kind === "book");
    const missing = {
      cover: copies.some((c) => !c.cover_url),
      genre: copies.some((c) => !c.genre),
      subgenre: copies.some((c) => !c.subgenre),
      // In a series but no number (a missing series can't be told apart
      // from a standalone, so it isn't a gap).
      seriesNumber: books.some((c) => !!c.series && c.series_number == null),
      // Library copies only -- the TBR has no year column.
      year: books.some((c) => c.year_released == null),
      pages: copies.some((c) => !c.page_count),
      words: copies.some((c) => !c.word_count),
      format: books.some((c) => !c.format_type),
      dates: books.some((c) => !c.date_started || (c.status !== "reading" && !c.date_finished)),
      narrator: books.some((c) => c.format_type === "audio" && !c.narrator),
    };
    if (!Object.values(missing).some(Boolean)) continue;
    const first = <T,>(f: (c: CopyRow) => T | null) => copies.map(f).find((v) => v != null && v !== "") ?? null;
    groups.push({
      key,
      title: copies[0].title,
      author: copies[0].author,
      coverUrl: first((c) => c.cover_url),
      genre: first((c) => c.genre),
      subgenre: first((c) => c.subgenre),
      series: first((c) => c.series),
      seriesNumber: first((c) => c.series_number),
      yearReleased: first((c) => c.year_released),
      pageCount: first((c) => c.page_count),
      wordCount: first((c) => c.word_count),
      copies: copies.map((c) => ({
        kind: c.kind,
        id: c.id,
        who: c.who,
        reading: c.status === "reading",
        dateStarted: c.date_started,
        dateFinished: c.date_finished,
        formatType: c.format_type,
        formatRaw: c.format_raw,
        narrator: c.narrator,
      })),
      missing,
    });
  }
  return groups;
}

export async function getFillInOptions(): Promise<FillInOptions> {
  const [genres, subgenres, raws, series, narrators] = await Promise.all([
    pool.query<{ v: string }>(`select genre as v from genres order by genre`),
    pool.query<SubgenreUse>(
      `select genre, subgenre, count(*)::int as n
       from (select genre, trim(subgenre) as subgenre from books union all select genre, trim(subgenre) from tbr) s
       where subgenre <> ''
       group by genre, subgenre`
    ),
    pool.query<{ v: string }>(`select distinct format_raw as v from books where nullif(trim(format_raw), '') is not null order by 1`),
    pool.query<{ v: string }>(`select distinct series as v from books where nullif(trim(series), '') is not null order by 1`),
    pool.query<{ v: string }>(`select distinct trim(narrator) as v from books where nullif(trim(narrator), '') is not null order by 1`),
  ]);
  return {
    genres: genres.rows.map((r) => r.v),
    subgenres: subgenres.rows,
    formatRaws: raws.rows.map((r) => r.v),
    series: series.rows.map((r) => r.v),
    narrators: narrators.rows.map((r) => r.v),
  };
}

export type FillInSave = {
  title: string;
  author: string;
  coverUrl: string | null;
  genre: string | null;
  subgenre: string | null;
  series: string | null;
  seriesNumber: number | null;
  yearReleased: number | null;
  pageCount: number | null;
  wordCount: number | null;
  // Fill blank word counts from each copy's own pages, 300-330 words a page.
  estimateWords: boolean;
  copies: { id: number; dateStarted: string | null; dateFinished: string | null; formatType: string | null; formatRaw: string | null; narrator: string | null }[];
};

export class FillInError extends Error {}

// Book-wide fields go on every copy (genre, subgenre and series replace what's
// there; year, pages and words only fill blanks -- each reader keeps their own
// edition's -- with a 300-330 words-a-page estimate where words are blank and
// pages were just given, or on request). Per-copy fields only touch that copy, and only the
// library copies of this book. Blank inputs never clear anything.
export async function saveFillIn(s: FillInSave): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ k: string }>(`select book_key($1, $2) as k`, [s.title, s.author]);
    const key = rows[0].k;

    if (s.genre) {
      const { rowCount } = await client.query(`select 1 from genres where genre = $1`, [s.genre]);
      if (!rowCount) throw new FillInError("That genre isn't in the list.");
    }
    for (const table of ["books", "tbr"]) {
      await client.query(
        `update ${table} set genre = coalesce($2, genre), subgenre = coalesce($3, subgenre),
                page_count = coalesce(page_count, $4),
                word_count = coalesce(word_count, $5::int,
                  case when page_count is null and $4::int is not null then $4::int * (300 + floor(random() * 31))
                       when $6 then page_count * (300 + floor(random() * 31)) end)
         where book_key(title, author) = $1`,
        [key, s.genre, s.subgenre, s.pageCount, s.wordCount, s.estimateWords]
      );
    }
    // Series lives on library copies only (the TBR has no series column).
    await client.query(
      `update books set series = coalesce($2, series), series_number = coalesce($3, series_number) where book_key(title, author) = $1`,
      [key, s.series, s.seriesNumber]
    );
    if (s.yearReleased != null) {
      await client.query(`update books set year_released = coalesce(year_released, $2) where book_key(title, author) = $1`, [key, s.yearReleased]);
    }

    for (const c of s.copies) {
      if (c.dateStarted && c.dateFinished && c.dateStarted > c.dateFinished) throw new FillInError("A start date is after its finish date.");
      if (c.formatType && !["physical", "ebook", "audio"].includes(c.formatType)) throw new FillInError("Unknown format.");
      const { rowCount } = await client.query(
        `update books set date_started = coalesce($2::date, date_started),
                date_finished = case when status = 'reading' then date_finished else coalesce($3::date, date_finished) end,
                year_read = case when status <> 'reading' and $3::date is not null then extract(year from $3::date)::int else year_read end,
                format_type = coalesce($4, format_type), format_raw = coalesce($5, format_raw),
                narrator = coalesce($7, narrator)
         where book_id = $1 and book_key(title, author) = $6`,
        [c.id, c.dateStarted, c.dateFinished, c.formatType, c.formatRaw, key, c.narrator]
      );
      if (!rowCount) throw new FillInError("A copy of this book has changed -- reload and try again.");
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  // The cover goes through master covers so it fills every empty copy and
  // greets anyone who adds the book later.
  if (s.coverUrl) await setMasterCover(s.title, s.author, s.coverUrl);
}
