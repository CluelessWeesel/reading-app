import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createInviteCode } from "@/lib/inviteCodes";

export async function POST(request: NextRequest) {
  const { user, error } = await requireAdmin();
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { note, max_uses, expires_on } = body as Record<string, unknown>;

  if (max_uses != null && (typeof max_uses !== "number" || !Number.isInteger(max_uses) || max_uses < 1)) {
    return NextResponse.json({ error: "Uses must be a whole number of at least 1, or blank for unlimited." }, { status: 400 });
  }
  if (expires_on != null && (typeof expires_on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(expires_on))) {
    return NextResponse.json({ error: "Expiry must be a date." }, { status: 400 });
  }

  const code = await createInviteCode({
    createdBy: user.id,
    note: typeof note === "string" ? note.trim() || null : null,
    maxUses: (max_uses as number | null | undefined) ?? null,
    // Good through the whole of the chosen day, not midnight at its start.
    expiresAt: expires_on ? `${expires_on}T23:59:59` : null,
  });
  return NextResponse.json({ code });
}
