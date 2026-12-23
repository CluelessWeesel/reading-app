import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { searchCatalog } from "@/lib/catalog";

// Search every book on LibriDen (lib/catalog.ts) for the add forms.
export async function GET(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ books: [] });
  return NextResponse.json({ books: await searchCatalog(q, user.id) });
}
