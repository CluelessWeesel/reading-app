import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { dismissRecommendation } from "@/lib/recommendations";

// "Not for me" -- the sender is never told.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireUser();
  if (error) return error;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  if (!(await dismissRecommendation(user.id, id))) return NextResponse.json({ error: "Recommendation not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
