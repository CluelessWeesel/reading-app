import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const bookId = Number(request.nextUrl.searchParams.get("bookId"));
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "bookId query param is required." }, { status: 400 });
  }

  const { rows } = await pool.query(
    `select id, question
     from prompts
     where active
       and id not in (select prompt_id from prompt_answers where book_id = $1 and user_id = $2)
     order by random()
     limit 5`,
    [bookId, user.id]
  );
  return NextResponse.json(rows);
}
