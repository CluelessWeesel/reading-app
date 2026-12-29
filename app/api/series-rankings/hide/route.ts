import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SERIES_LIST_NAMES } from "@/app/rankings/types";

// Hides a series from (or shows it again on) one of the reader's own series
// lists. The row is kept -- so nothing re-adds it -- and seriesData.ts moves
// hidden rows below the ranked ones on the next load.
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  const { list_name, series, hidden } = (body ?? {}) as Record<string, unknown>;
  if (typeof list_name !== "string" || !(SERIES_LIST_NAMES as readonly string[]).includes(list_name)) {
    return NextResponse.json({ error: "Unknown list." }, { status: 400 });
  }
  if (typeof series !== "string" || !series.trim() || typeof hidden !== "boolean") {
    return NextResponse.json({ error: "Expected { list_name, series, hidden }." }, { status: 400 });
  }
  // A series shown again goes to the bottom of the ranked rows.
  const { rowCount } = await pool.query(
    `update series_rankings set hidden = $4,
       rank = case when $4 then rank else (select coalesce(max(rank), 0) + 1 from series_rankings where user_id = $1 and list_name = $2) end
     where user_id = $1 and list_name = $2 and series = $3`,
    [user.id, list_name, series, hidden]
  );
  if (!rowCount) return NextResponse.json({ error: "That series isn't on this list." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
