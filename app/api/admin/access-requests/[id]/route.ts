import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { approvalEmail, sendEmail } from "@/lib/email";
import { createInviteCode } from "@/lib/inviteCodes";

// Approve (issues a single-use invite code for this person and emails them
// the sign-up link) or decline a pending request. If the email fails, /admin
// still shows the link to copy and send by hand.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireAdmin();
  if (error) return error;

  const idNum = Number((await params).id);
  if (!Number.isInteger(idNum)) return NextResponse.json({ error: "Invalid request id" }, { status: 400 });

  const body = await request.json().catch(() => null);
  const status = body && typeof body === "object" ? (body as Record<string, unknown>).status : undefined;
  if (status !== "approved" && status !== "declined") {
    return NextResponse.json({ error: "status must be 'approved' or 'declined'." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ name: string; email: string; status: string }>(
      `select name, email, status from access_requests where id = $1 for update`,
      [idNum]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    if (rows[0].status !== "pending") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "That request has already been decided." }, { status: 409 });
    }

    const code =
      status === "approved"
        ? await createInviteCode({ createdBy: user.id, note: `Request: ${rows[0].name}`, maxUses: 1, expiresAt: null }, client)
        : null;
    await client.query(`update access_requests set status = $1, decided_at = now(), invite_code = $2 where id = $3`, [
      status,
      code,
      idNum,
    ]);
    await client.query("COMMIT");

    // Sent only after the commit, so an email never goes out for an approval
    // that then rolled back. The link points at whichever site handled this
    // request (localhost in dev, the real domain in production).
    let emailed = false;
    if (code) {
      const signupUrl = `${request.nextUrl.origin}/signup?code=${encodeURIComponent(code)}`;
      emailed = await sendEmail({ to: rows[0].email, ...approvalEmail(rows[0].name, signupUrl) });
    }
    return NextResponse.json({ id: idNum, status, invite_code: code, emailed });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(err);
    return NextResponse.json({ error: "Failed to update the request." }, { status: 500 });
  } finally {
    client.release();
  }
}
