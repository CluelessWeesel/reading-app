import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getRecipients } from "@/lib/recommendations";

// Who one of your books could go to (?book_id=), with what's known about
// each: already sent, and -- only where they share it -- on their TBR /
// already read.
export async function GET(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const bookId = Number(request.nextUrl.searchParams.get("book_id"));
  if (!Number.isInteger(bookId)) return NextResponse.json({ error: "Expected ?book_id=" }, { status: 400 });
  const recipients = await getRecipients(user.id, bookId);
  if (!recipients) return NextResponse.json({ error: "Book not found." }, { status: 404 });
  return NextResponse.json(recipients);
}
