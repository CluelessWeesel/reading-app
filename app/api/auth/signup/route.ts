import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uniqueHandleFor } from "@/lib/sharing";

const MIN_PASSWORD_LENGTH = 8;

// Open sign-up is switched off in Supabase, so this is the only way an
// account gets created: the invite code is checked (and its row locked, so
// two people can't both take the last use) before the user is created with
// the secret key. The browser then signs in with the same credentials.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { code, displayName, email, password } = body as Record<string, unknown>;

  if (typeof code !== "string" || !code.trim()) {
    return NextResponse.json({ error: "Enter your invite code." }, { status: 400 });
  }
  if (typeof displayName !== "string" || !displayName.trim()) {
    return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  }
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` }, { status: 400 });
  }
  const codeVal = code.trim().toUpperCase();

  const client = await pool.connect();
  let createdUserId: string | null = null;
  const admin = createSupabaseAdminClient();
  try {
    await client.query("BEGIN");

    const { rows } = await client.query<{ active: boolean; expired: boolean; full: boolean }>(
      `select active,
              coalesce(expires_at < now(), false) as expired,
              coalesce(uses >= max_uses, false) as full
       from invite_codes where code = $1 for update`,
      [codeVal]
    );
    const invite = rows[0];
    if (!invite || !invite.active || invite.expired || invite.full) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "That invite code isn't valid (or has been used up)." }, { status: 400 });
    }

    const { data, error } = await admin.auth.admin.createUser({
      email: email.trim(),
      password,
      // The invite code is the proof of legitimacy here, so skip the
      // confirmation email -- they can sign in straight away.
      email_confirm: true,
      user_metadata: { display_name: displayName.trim() },
    });
    if (error || !data.user) {
      await client.query("ROLLBACK");
      const taken = error?.code === "email_exists" || /already been registered/i.test(error?.message ?? "");
      return NextResponse.json(
        { error: taken ? "An account with that email already exists -- try signing in." : error?.message ?? "Couldn't create the account." },
        { status: taken ? 409 : 500 }
      );
    }
    createdUserId = data.user.id;

    const handle = await uniqueHandleFor(client, displayName.trim());
    await client.query(`insert into profiles (user_id, display_name, handle) values ($1, $2, $3)`, [
      createdUserId,
      displayName.trim(),
      handle,
    ]);
    await client.query(`insert into invite_code_uses (code, user_id) values ($1, $2)`, [codeVal, createdUserId]);
    await client.query(`update invite_codes set uses = uses + 1 where code = $1`, [codeVal]);

    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    // The auth user lives outside this transaction -- remove it so a failed
    // signup doesn't leave an account with no profile and an unspent code.
    if (createdUserId) await admin.auth.admin.deleteUser(createdUserId).catch(() => {});
    console.error(err);
    return NextResponse.json({ error: "Couldn't create the account." }, { status: 500 });
  } finally {
    client.release();
  }
}
