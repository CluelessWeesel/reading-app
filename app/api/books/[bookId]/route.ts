import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { todayLocalIso } from "@/app/shared/isoDate";
import { classifyYearEdit } from "@/app/shared/adjustmentWindow";
import { ADJUSTMENT_LIMIT, getAdjustmentUsedBookIds } from "@/app/shared/adjustmentBudget";
import { resolveAuthorId } from "@/app/shared/resolveAuthorId";

const FORMAT_TYPES = new Set(["audio", "physical", "ebook"]);

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

// Only title is required. author/genre/format_raw/format_type/page_count/
// year_read are nullable at the DB level -- a currently-reading book (from
// the "start a book" flow) legitimately has these unset until it's
// finished, so each is validated only when provided, not required outright.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { user, error } = await requireUser();
  if (error) return error;
  const { bookId } = await params;
  const bookIdNum = Number(bookId);
  if (!Number.isInteger(bookIdNum)) {
    return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const {
    title,
    author,
    series,
    series_number,
    genre,
    subgenre,
    year_released,
    year_read,
    score,
    format_raw,
    format_type,
    word_count,
    page_count,
    narrator,
    reread,
    date_started,
    date_finished,
    isbn,
    status,
    review,
    review_shared,
    reason,
    historicalConfirmed,
    gateway_book_id,
    gateway_person,
    gateway_source,
    gateway_note,
    gateway_touched,
    audio_minutes,
  } = body as Record<string, unknown>;

  if (typeof title !== "string" || !title.trim()) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }
  if (author != null && (typeof author !== "string" || !author.trim())) {
    return NextResponse.json({ error: "Author must be a non-empty string, or omitted." }, { status: 400 });
  }
  if (genre != null && (typeof genre !== "string" || !genre.trim())) {
    return NextResponse.json({ error: "Genre must be a non-empty string, or omitted." }, { status: 400 });
  }
  if (format_raw != null && (typeof format_raw !== "string" || !format_raw.trim())) {
    return NextResponse.json({ error: "Format (raw) must be a non-empty string, or omitted." }, { status: 400 });
  }
  if (format_type != null && (typeof format_type !== "string" || !FORMAT_TYPES.has(format_type))) {
    return NextResponse.json({ error: "Format type must be audio, physical, or ebook." }, { status: 400 });
  }
  if (year_read != null && (!isFiniteNumber(year_read) || !Number.isInteger(year_read))) {
    return NextResponse.json({ error: "Year read must be a whole number." }, { status: 400 });
  }
  if (page_count != null && (!isFiniteNumber(page_count) || !Number.isInteger(page_count) || page_count <= 0)) {
    return NextResponse.json({ error: "Page count must be a positive whole number." }, { status: 400 });
  }
  if (audio_minutes != null && (!isFiniteNumber(audio_minutes) || !Number.isInteger(audio_minutes) || audio_minutes <= 0)) {
    return NextResponse.json({ error: "Audiobook length must be a positive number of minutes." }, { status: 400 });
  }
  if (series_number != null && !isFiniteNumber(series_number)) {
    return NextResponse.json({ error: "Series number must be a number." }, { status: 400 });
  }
  if (year_released != null && (!isFiniteNumber(year_released) || !Number.isInteger(year_released))) {
    return NextResponse.json({ error: "Year released must be a whole number." }, { status: 400 });
  }
  if (word_count != null && !isFiniteNumber(word_count)) {
    return NextResponse.json({ error: "Word count must be a number." }, { status: 400 });
  }
  if (score != null) {
    if (!isFiniteNumber(score) || score < 0.5 || score > 5 || Math.round(score * 2) !== score * 2) {
      return NextResponse.json({ error: "Score must be between 0.5 and 5, in steps of 0.5." }, { status: 400 });
    }
  }
  if (subgenre != null && (typeof subgenre !== "string" || !subgenre.trim())) {
    return NextResponse.json({ error: "Subgenre must be a non-empty string, or omitted." }, { status: 400 });
  }
  if (
    typeof date_started === "string" &&
    typeof date_finished === "string" &&
    date_started &&
    date_finished &&
    date_started > date_finished
  ) {
    return NextResponse.json({ error: "Date finished can't be before date started." }, { status: 400 });
  }
  if (gateway_book_id != null && (!isFiniteNumber(gateway_book_id) || !Number.isInteger(gateway_book_id))) {
    return NextResponse.json({ error: "Gateway book id must be a whole number, or omitted." }, { status: 400 });
  }
  if (gateway_person != null && (typeof gateway_person !== "string" || !gateway_person.trim())) {
    return NextResponse.json({ error: "Gateway person must be a non-empty string, or omitted." }, { status: 400 });
  }
  if (gateway_source != null && (typeof gateway_source !== "string" || !gateway_source.trim())) {
    return NextResponse.json({ error: "Gateway source must be a non-empty string, or omitted." }, { status: 400 });
  }
  if (gateway_note != null && (typeof gateway_note !== "string" || !gateway_note.trim())) {
    return NextResponse.json({ error: "Gateway note must be a non-empty string, or omitted." }, { status: 400 });
  }
  const gatewayFieldsSet = [gateway_book_id, gateway_person, gateway_source].filter((v) => v != null).length;
  if (gatewayFieldsSet > 1) {
    return NextResponse.json(
      { error: "A gateway can be a book, a person, or a source -- only one at a time." },
      { status: 400 }
    );
  }

  const authorVal = typeof author === "string" ? author.trim() || null : null;
  const genreVal = typeof genre === "string" ? genre.trim() || null : null;
  const subgenreVal = typeof subgenre === "string" ? subgenre.trim() || null : null;
  const formatRawVal = typeof format_raw === "string" ? format_raw.trim() || null : null;
  const formatTypeVal = typeof format_type === "string" ? format_type : null;
  const seriesVal = typeof series === "string" ? series.trim() || null : null;
  const narratorVal = typeof narrator === "string" ? narrator.trim() || null : null;
  const isbnVal = typeof isbn === "string" ? isbn.trim() || null : null;
  const statusVal = typeof status === "string" ? status.trim() || null : null;
  const dateStartedVal = typeof date_started === "string" ? date_started || null : null;
  const dateFinishedVal = typeof date_finished === "string" ? date_finished || null : null;
  const reviewVal = typeof review === "string" ? review.trim() || null : null;
  // Omitted = keep what's stored; an empty review is never shared.
  const reviewSharedVal = typeof review_shared === "boolean" ? review_shared : null;
  const gatewayBookIdVal = typeof gateway_book_id === "number" ? gateway_book_id : null;
  const gatewayPersonVal = typeof gateway_person === "string" ? gateway_person.trim() || null : null;
  const gatewaySourceVal = typeof gateway_source === "string" ? gateway_source.trim() || null : null;
  const gatewayNoteVal = typeof gateway_note === "string" ? gateway_note.trim() || null : null;
  const gatewayTouched = gateway_touched === true;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: currentRows } = await client.query<{ score: number | null; year_read: number | null }>(
      `select score::float8 as score, year_read from books where book_id = $1 and user_id = $2 for update`,
      [bookIdNum, user.id]
    );
    if (currentRows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }
    const oldScore = currentRows[0].score;
    const newScoreVal: number | null = score ?? null;
    const scoreChanged = oldScore !== newScoreVal;

    // The score-change gate only applies when the score is actually moving,
    // and is scoped to the book's own year_read -- editing any other field
    // on a past-year book (fixing a typo'd review, say) isn't part of this
    // feature and stays unrestricted.
    if (scoreChanged && currentRows[0].year_read != null) {
      const classification = classifyYearEdit(currentRows[0].year_read, todayLocalIso());
      const reasonVal = typeof reason === "string" ? reason.trim() : "";
      if (classification === "adjustment") {
        if (!reasonVal) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { error: "A short reason is required for an adjustment-window change." },
            { status: 400 }
          );
        }
        const used = await getAdjustmentUsedBookIds(client, user.id, currentRows[0].year_read);
        if (!used.has(bookIdNum) && used.size >= ADJUSTMENT_LIMIT) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { error: `You've already used all ${ADJUSTMENT_LIMIT} adjustments for ${currentRows[0].year_read}.` },
            { status: 403 }
          );
        }
      } else if (classification === "historical" && historicalConfirmed !== true) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `${currentRows[0].year_read} is outside its adjustment window. Confirm to edit its score anyway.`,
            requiresConfirmation: true,
          },
          { status: 409 }
        );
      }
    }

    // Resolved fresh from the author name on every save -- not just at
    // creation -- so an older book that was never linked (or had its author
    // typo-fixed) self-heals the moment its edit form is saved, rather than
    // needing another manual re-run of scripts/backfill-authors.ts.
    const authorIdVal = await resolveAuthorId(client, authorVal);

    // predicted_score/margin/at are deliberately never written here: a
    // prediction is set on the TBR entry and carried over by start-book, then
    // locked. Writing them from this route meant any caller that omitted the
    // fields (the finish ceremony's Confirm Details step did) wiped them.
    const { rows, rowCount } = await client.query(
      `update books as b set
         title = $1, author = $2, series = $3, series_number = $4, genre = $5,
         year_released = $6, year_read = $7, score = $8, format_raw = $9,
         format_type = $10, word_count = $11, page_count = $12, narrator = $13,
         reread = $14, date_started = $15, date_finished = $16, isbn = $17, status = $18,
         review = $19, subgenre = $20,
         review_shared = case when $19::text is null then false else coalesce($29::boolean, b.review_shared) end,
         author_id = $21, gateway_book_id = $22, gateway_person = $23, gateway_source = $24,
         gateway_note = $25,
         gateway_checked_at = case when $26 then coalesce(b.gateway_checked_at, now()) else b.gateway_checked_at end,
         -- Omitted = keep: most callers (score, review, gateway steps) don't send it.
         audio_minutes = case when $30::boolean then $31::int else b.audio_minutes end
       where b.book_id = $27 and b.user_id = $28
       returning
         b.book_id, b.title, b.author, b.series, b.genre, b.subgenre, b.year_released, b.year_read,
         b.format_raw, b.format_type, b.page_count, b.narrator, b.reread, b.read_number, b.read_number_set, b.isbn, b.status, b.cover_url,
         b.review, b.review_shared, b.legacy_notes, b.audio_minutes,
         b.series_number::float8 as series_number,
         b.score::float8 as score,
         b.word_count::float8 as word_count,
         b.predicted_score::float8 as predicted_score,
         b.predicted_margin::float8 as predicted_margin,
         to_char(b.date_started, 'YYYY-MM-DD') as date_started,
         to_char(b.date_finished, 'YYYY-MM-DD') as date_finished,
         b.gateway_book_id, b.gateway_person, b.gateway_source, b.gateway_note,
         to_char(b.gateway_checked_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as gateway_checked_at,
         (select gb.title from books gb where gb.book_id = b.gateway_book_id and gb.user_id = b.user_id) as gateway_book_title,
         (select gb.author from books gb where gb.book_id = b.gateway_book_id and gb.user_id = b.user_id) as gateway_book_author,
         (select gb.cover_url from books gb where gb.book_id = b.gateway_book_id and gb.user_id = b.user_id) as gateway_book_cover_url`,
      [
        title.trim(),
        authorVal,
        seriesVal,
        series_number ?? null,
        genreVal,
        year_released ?? null,
        year_read ?? null,
        score ?? null,
        formatRawVal,
        formatTypeVal,
        word_count ?? null,
        page_count ?? null,
        narratorVal,
        Boolean(reread),
        dateStartedVal,
        dateFinishedVal,
        isbnVal,
        statusVal,
        reviewVal,
        subgenreVal,
        authorIdVal,
        gatewayBookIdVal,
        gatewayPersonVal,
        gatewaySourceVal,
        gatewayNoteVal,
        gatewayTouched,
        bookIdNum,
        user.id,
        reviewSharedVal,
        "audio_minutes" in (body as object),
        audio_minutes ?? null,
      ]
    );

    if (rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    if (scoreChanged && currentRows[0].year_read != null) {
      const classification = classifyYearEdit(currentRows[0].year_read, todayLocalIso());
      const reasonVal = typeof reason === "string" ? reason.trim() : "";
      await client.query(
        `insert into score_changes (user_id, book_id, year, old_score, new_score, reason) values ($6, $1, $2, $3, $4, $5)`,
        [bookIdNum, currentRows[0].year_read, oldScore, newScoreVal, classification === "adjustment" ? reasonVal : null, user.id]
      );
    }

    // book_rankings keeps its own copy of the score and title (taken when the
    // book was placed) -- follow any change so the rankings never show stale ones.
    await client.query(
      `update book_rankings set score = $1, title = $2
       where book_id = $3 and user_id = $4 and (score is distinct from $1 or title is distinct from $2)`,
      [newScoreVal, title.trim(), bookIdNum, user.id]
    );

    // book_narrators follows books.narrator by trigger (migration 0055).

    // A hand-set read number (which read this is, when earlier ones were
    // never logged); omitted = keep, null = back to automatic.
    if ("read_number_set" in body) {
      const n = (body as Record<string, unknown>).read_number_set;
      const value = n == null || n === "" ? null : Number(n);
      if (value != null && !(Number.isInteger(value) && value >= 1 && value <= 99)) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Read number must be a whole number from 1." }, { status: 400 });
      }
      await client.query(`update books set read_number_set = $1 where book_id = $2 and user_id = $3`, [value, bookIdNum, user.id]);
    }
    // read_number is worked out by trigger after the write (migration 0056),
    // so the value returned above can be the old one.
    const { rows: numbered } = await client.query<{ read_number: number | null; read_number_set: number | null }>(
      `select read_number, read_number_set from books where book_id = $1 and user_id = $2`,
      [bookIdNum, user.id]
    );
    Object.assign(rows[0], numbered[0]);

    await client.query("COMMIT");
    return NextResponse.json(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    if (err && typeof err === "object" && "code" in err) {
      if (err.code === "23503") {
        const gateway = "constraint" in err && err.constraint === "books_gateway_book_owner_fkey";
        return NextResponse.json(
          { error: gateway ? "That gateway book wasn't found." : "That genre doesn't exist in the genres table." },
          { status: 400 }
        );
      }
      // P0001 is check_gateway_book_acyclic()'s own RAISE EXCEPTION (see
      // 0031_gateway_tracking.sql) -- its message is already written to be
      // read directly by a human, unlike a raw constraint violation.
      if (err.code === "P0001" && "message" in err && typeof err.message === "string") {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      if (err.code === "23514") {
        return NextResponse.json({ error: "That gateway combination isn't allowed." }, { status: 400 });
      }
    }
    console.error(err);
    return NextResponse.json({ error: "Save failed." }, { status: 500 });
  } finally {
    client.release();
  }
}

// Deletes the book outright (cascades to current_books, book_ratings, prompt_answers).
// book_rankings has a plain FK with no ON DELETE clause, so any ranking slot for this
// book is removed first, shifting everything below it back up to keep ranks consecutive.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { user, error } = await requireUser();
  if (error) return error;
  const { bookId } = await params;
  const bookIdNum = Number(bookId);
  if (!Number.isInteger(bookIdNum)) {
    return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("begin");

    // Ownership first: the ranking cleanup below must never run for a book
    // that isn't this user's.
    const { rowCount: owned } = await client.query(`select 1 from books where book_id = $1 and user_id = $2 for update`, [
      bookIdNum,
      user.id,
    ]);
    if (owned === 0) {
      await client.query("rollback");
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    const { rows: rankingRows } = await client.query(
      `delete from book_rankings where book_id = $1 and user_id = $2 returning list_id, rank`,
      [bookIdNum, user.id]
    );
    for (const { list_id, rank } of rankingRows) {
      await client.query(
        `update book_rankings set rank = rank - 1 where user_id = $3 and list_id = $1 and rank > $2`,
        [list_id, rank, user.id]
      );
    }

    const { rowCount } = await client.query(`delete from books where book_id = $1 and user_id = $2`, [bookIdNum, user.id]);
    if (rowCount === 0) {
      await client.query("rollback");
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    await client.query("commit");
    return NextResponse.json({ book_id: bookIdNum });
  } catch (err) {
    await client.query("rollback");
    console.error(err);
    return NextResponse.json({ error: "Delete failed." }, { status: 500 });
  } finally {
    client.release();
  }
}
