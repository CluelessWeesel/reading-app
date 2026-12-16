import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

// Public (signed-out) endpoint behind /request-access. Kept deliberately
// dumb: store the request for the admin to decide on. Length caps stop it
// being used to dump arbitrary amounts of text into the database.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { name, email, note } = body as Record<string, unknown>;

  if (typeof name !== "string" || !name.trim() || name.length > 100) {
    return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  }
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 200) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (note != null && (typeof note !== "string" || note.length > 1000)) {
    return NextResponse.json({ error: "Keep the note under 1000 characters." }, { status: 400 });
  }

  // One pending request per email is plenty -- a repeat submission just
  // reports success again rather than stacking duplicates.
  await pool.query(
    `insert into access_requests (name, email, note)
     select $1, $2, $3
     where not exists (select 1 from access_requests where lower(email) = lower($2) and status = 'pending')`,
    [name.trim(), email.trim(), typeof note === "string" ? note.trim() || null : null]
  );
  return NextResponse.json({ ok: true });
}
