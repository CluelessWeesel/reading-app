import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { removeMasterCover, setMasterCover } from "@/lib/masterCovers";

// Set a book's master cover: { title, author, cover_url }. Fills that book's
// empty covers on every account; never replaces one someone set.
export async function POST(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const author = typeof body?.author === "string" ? body.author.trim() : "";
  const coverUrl = typeof body?.cover_url === "string" ? body.cover_url.trim() : "";
  if (!title || !author) return NextResponse.json({ error: "Title and author are both needed to match the book." }, { status: 400 });
  if (!/^https?:\/\/\S+$/.test(coverUrl)) return NextResponse.json({ error: "Cover must be an http(s) image link." }, { status: 400 });

  const result = await setMasterCover(title, author, coverUrl);
  return NextResponse.json(result);
}

// Remove a master: { key }. Covers already filled from it stay.
export async function DELETE(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const key = typeof body?.key === "string" ? body.key : "";
  if (!key) return NextResponse.json({ error: "Expected { key }" }, { status: 400 });
  if (!(await removeMasterCover(key))) return NextResponse.json({ error: "No master cover for that book." }, { status: 404 });
  return NextResponse.json({ key });
}
