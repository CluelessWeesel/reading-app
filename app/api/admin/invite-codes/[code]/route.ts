import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

// Switch a code on or off. Codes are never deleted -- invite_code_uses
// keeps the record of who signed up with which one.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { code } = await params;
  const body = await request.json().catch(() => null);
  const active = body && typeof body === "object" ? (body as Record<string, unknown>).active : undefined;
  if (typeof active !== "boolean") {
    return NextResponse.json({ error: "Expected { active: boolean }" }, { status: 400 });
  }

  const { rowCount } = await pool.query(`update invite_codes set active = $1 where code = $2`, [active, code]);
  if (rowCount === 0) return NextResponse.json({ error: "Code not found" }, { status: 404 });
  return NextResponse.json({ code, active });
}
