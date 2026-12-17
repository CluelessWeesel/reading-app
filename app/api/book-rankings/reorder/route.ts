import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { todayLocalIso } from "@/app/shared/isoDate";
import { classifyYearEdit } from "@/app/shared/adjustmentWindow";
import { ADJUSTMENT_LIMIT, getAdjustmentUsedBookIds } from "@/app/shared/adjustmentBudget";

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

// Moves an already-ranked book to a new position within its year's list.
// Unlike /api/book-rankings/insert (which needs the client to resupply
// title/score/had_star for a brand-new placement), this only ever touches a
// row that already exists -- so those fields are read back from the row
// being moved rather than trusted from the request body.
//
// Every reorder is classified against today's date (see
// app/shared/adjustmentWindow.ts): "current" (the year still being read)
// proceeds exactly as before; "adjustment" (the just-ended year, inside
// its Dec25-Jan31 window) requires a reason and is capped at 5 distinct
// books; "historical" (any other already-finalized year) requires an
// explicit historicalConfirmed flag -- a real server-side gate, not just a
// client-side nicety, so a stray call can't silently drift old data.
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { year, book_id, rank, reason, historicalConfirmed } = body as Record<string, unknown>;

  if (!isFiniteNumber(year) || !Number.isInteger(year)) {
    return NextResponse.json({ error: "year must be a whole number." }, { status: 400 });
  }
  if (!isFiniteNumber(book_id)) {
    return NextResponse.json({ error: "book_id is required." }, { status: 400 });
  }
  if (!isFiniteNumber(rank) || !Number.isInteger(rank) || rank < 1) {
    return NextResponse.json({ error: "rank must be a positive whole number." }, { status: 400 });
  }

  const classification = classifyYearEdit(year, todayLocalIso());
  const reasonVal = typeof reason === "string" ? reason.trim() : "";
  if (classification === "adjustment" && !reasonVal) {
    return NextResponse.json({ error: "A short reason is required for an adjustment-window change." }, { status: 400 });
  }
  if (classification === "historical" && historicalConfirmed !== true) {
    return NextResponse.json(
      {
        error: `${year} is outside its adjustment window. Confirm to edit it anyway.`,
        requiresConfirmation: true,
      },
      { status: 409 }
    );
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (classification === "adjustment") {
      const used = await getAdjustmentUsedBookIds(client, user.id, year);
      if (!used.has(book_id) && used.size >= ADJUSTMENT_LIMIT) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: `You've already used all ${ADJUSTMENT_LIMIT} adjustments for ${year}.` },
          { status: 403 }
        );
      }
    }

    const { rows: listRows } = await client.query(
      `select distinct list_id from book_rankings where user_id = $2 and year = $1 limit 1`,
      [year, user.id]
    );
    const listId: string | undefined = listRows[0]?.list_id;
    if (!listId) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "No ranked list exists for that year." }, { status: 404 });
    }

    const { rows: existingRows } = await client.query(
      `delete from book_rankings where user_id = $3 and list_id = $1 and book_id = $2
       returning rank, title, score, had_star`,
      [listId, book_id, user.id]
    );
    if (existingRows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Book is not ranked for that year." }, { status: 404 });
    }
    const { rank: oldRank, title, score, had_star } = existingRows[0];

    await client.query(
      `update book_rankings set rank = rank - 1 where user_id = $3 and list_id = $1 and rank > $2`,
      [listId, oldRank, user.id]
    );
    // Deferred unique(list_id, rank) constraint lets this multi-row shift
    // land consistently -- see migration 0010.
    await client.query(
      `update book_rankings set rank = rank + 1 where user_id = $3 and list_id = $1 and rank >= $2`,
      [listId, rank, user.id]
    );

    await client.query(
      `insert into book_rankings (user_id, list_id, rank, title, book_id, score, had_star, year)
       values ($8, $1, $2, $3, $4, $5, $6, $7)`,
      [listId, rank, title, book_id, score, had_star, year, user.id]
    );

    if (oldRank !== rank) {
      await client.query(
        `insert into rank_changes (user_id, book_id, year, old_rank, new_rank, reason) values ($6, $1, $2, $3, $4, $5)`,
        [book_id, year, oldRank, rank, classification === "adjustment" ? reasonVal : null, user.id]
      );
    }

    await client.query("COMMIT");
    return NextResponse.json({ list_id: listId, rank });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return NextResponse.json({ error: "Failed to reorder." }, { status: 500 });
  } finally {
    client.release();
  }
}
