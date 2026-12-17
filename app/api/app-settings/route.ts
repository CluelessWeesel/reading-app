import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;
  const { rows } = await pool.query<{ key: string; value: string }>(`select key, value from app_settings where user_id = $1`, [
    user.id,
  ]);
  return NextResponse.json({ settings: rows });
}

export async function PUT(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { key, value } = body as Record<string, unknown>;
  if (typeof key !== "string" || !key.trim()) {
    return NextResponse.json({ error: "key is required." }, { status: 400 });
  }
  if (typeof value !== "string") {
    return NextResponse.json({ error: "value must be a string." }, { status: 400 });
  }

  await pool.query(
    `insert into app_settings (user_id, key, value) values ($1, $2, $3)
     on conflict (user_id, key) do update set value = excluded.value`,
    [user.id, key.trim(), value]
  );

  return NextResponse.json({ key: key.trim(), value });
}
