import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { acceptRecommendation, RecError } from "@/lib/recommendations";

// Add a recommendation to your TBR.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireUser();
  if (error) return error;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    return NextResponse.json({ outcome: await acceptRecommendation(user.id, id) });
  } catch (err) {
    if (err instanceof RecError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error(err);
    return NextResponse.json({ error: "Couldn't add that." }, { status: 500 });
  }
}
