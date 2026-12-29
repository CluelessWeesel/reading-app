import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SERIES_LIST_NAMES, STATUS_FLAGS } from "@/app/rankings/types";

// Editing status_flag is independent of rank -- a series can flip between
// Complete/Not Complete/Unpublished at any time as the user's situation
// changes, with no effect on its position. Not a rank change, so this never
// touches series_rank_changes (mirrors how book_rankings' other fields like
// score/had_star aren't logged either -- only rank moves are).
// Which row of the series: 1 its first read, 2+ a reread row (migration 0057).
function readNumberOf(v: unknown): number | null {
  if (v == null) return 1;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : null;
}

export async function PATCH(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { list_name, series, status_flag, read_number } = body as Record<string, unknown>;
  const readNumber = readNumberOf(read_number);
  if (readNumber == null) return NextResponse.json({ error: "Invalid read_number." }, { status: 400 });

  if (typeof list_name !== "string" || !SERIES_LIST_NAMES.includes(list_name as (typeof SERIES_LIST_NAMES)[number])) {
    return NextResponse.json({ error: "Invalid list_name." }, { status: 400 });
  }
  if (typeof series !== "string" || !series.trim()) {
    return NextResponse.json({ error: "series is required." }, { status: 400 });
  }
  if (typeof status_flag !== "string" || !STATUS_FLAGS.includes(status_flag as (typeof STATUS_FLAGS)[number])) {
    return NextResponse.json({ error: "Invalid status_flag." }, { status: 400 });
  }

  try {
    const { rowCount } = await pool.query(
      `update series_rankings set status_flag = $1 where user_id = $4 and list_name = $2 and series = $3 and read_number = $5`,
      [status_flag, list_name, series, user.id, readNumber]
    );
    if (rowCount === 0) {
      return NextResponse.json({ error: "Series is not in that list." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to update status." }, { status: 500 });
  }
}
