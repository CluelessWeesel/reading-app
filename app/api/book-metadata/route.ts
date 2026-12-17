import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// Genre options (constrained by the genres table FK), series autocomplete
// suggestions, and subgenre autocomplete suggestions -- for edit forms that
// live outside /library (e.g. the Currently Reading panel) and so don't
// already have this from a server component fetch. Subgenre is free text
// (no dedicated table like genre has), so its suggestion list is every
// distinct value already in use across both books and the TBR -- the
// signed-in user's own, so suggestions never reveal what others read.
export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;
  const [genres, series, subgenres] = await Promise.all([
    pool.query<{ genre: string }>(`select genre from genres order by genre asc`),
    pool.query<{ series: string }>(
      `select distinct series from books where user_id = $1 and series is not null order by series asc`,
      [user.id]
    ),
    pool.query<{ subgenre: string }>(
      `select distinct subgenre from (
         select subgenre from books where user_id = $1 and subgenre is not null
         union
         select subgenre from tbr where user_id = $1 and subgenre is not null
       ) s order by subgenre asc`,
      [user.id]
    ),
  ]);
  return NextResponse.json({
    genres: genres.rows.map((r) => r.genre),
    series: series.rows.map((r) => r.series),
    subgenres: subgenres.rows.map((r) => r.subgenre),
  });
}
