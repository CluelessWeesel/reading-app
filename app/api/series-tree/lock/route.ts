import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

// Admin only: lock a family-tree link so no one else can change it, or
// unlock it again.
export async function POST(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = await request.json().catch(() => null);
  const { series, locked } = (body ?? {}) as Record<string, unknown>;
  if (typeof series !== "string" || !series.trim() || typeof locked !== "boolean") {
    return NextResponse.json({ error: "Expected { series, locked }." }, { status: 400 });
  }
  const { rowCount } = await pool.query(`update series set locked = $2 where series = $1`, [series.trim(), locked]);
  if (!rowCount) return NextResponse.json({ error: "No such link." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
