import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Permanently deletes the signed-in account and everything in it. Every
// personal table's user_id references auth.users with on delete cascade,
// so removing the auth user removes all of their rows in one statement.
// Requires the literal confirmation text, and refuses for admins so the
// site can never be left without one.
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if ((body as Record<string, unknown> | null)?.confirm !== "DELETE") {
    return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  }
  if (user.isAdmin) {
    return NextResponse.json({ error: "Admin accounts can't be deleted from here." }, { status: 403 });
  }

  const { error } = await createSupabaseAdminClient().auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Account deletion failed:", error);
    return NextResponse.json({ error: "Couldn't delete the account -- try again." }, { status: 500 });
  }

  // Clear the now-dead session cookies on the way out.
  await (await createSupabaseServerClient()).auth.signOut().catch(() => {});
  return NextResponse.json({ ok: true });
}
