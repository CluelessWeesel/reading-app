import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { RecError, sendRecommendation } from "@/lib/recommendations";

// Recommend one of your books: { book_id, to_handle, note?, include_score? }.
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const bookId = body?.book_id;
  const toHandle = body?.to_handle;
  if (typeof bookId !== "number" || !Number.isInteger(bookId) || typeof toHandle !== "string") {
    return NextResponse.json({ error: "Expected { book_id, to_handle }" }, { status: 400 });
  }
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) || null : null;

  try {
    await sendRecommendation(user.id, { bookId, toHandle, note, includeScore: body?.include_score !== false });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    if (err instanceof RecError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error(err);
    return NextResponse.json({ error: "Couldn't send that." }, { status: 500 });
  }
}
