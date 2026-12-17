import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// Sets (or, with a null/blank URL, clears) a person/source root's photo.
// Keyed by node key rather than an id, same as place-node -- these roots
// are only free text on books/tbr, with no row of their own.
export async function PATCH(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { node_key, photo_url } = body as Record<string, unknown>;

  if (typeof node_key !== "string" || !(node_key.startsWith("person:") || node_key.startsWith("source:"))) {
    return NextResponse.json({ error: "node_key must be a person:... or source:... key." }, { status: 400 });
  }
  if (photo_url != null && typeof photo_url !== "string") {
    return NextResponse.json({ error: "photo_url must be a string or null." }, { status: 400 });
  }
  const photoUrl = photo_url?.trim() || null;

  try {
    if (photoUrl) {
      await pool.query(
        `insert into gateway_node_photos (user_id, node_key, photo_url) values ($3, $1, $2)
         on conflict (user_id, node_key) do update set photo_url = excluded.photo_url`,
        [node_key, photoUrl, user.id]
      );
    } else {
      await pool.query(`delete from gateway_node_photos where user_id = $2 and node_key = $1`, [node_key, user.id]);
    }
    return NextResponse.json({ node_key, photo_url: photoUrl });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to save photo." }, { status: 500 });
  }
}
