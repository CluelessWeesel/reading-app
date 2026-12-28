import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// Moves several already-placed books' X at once -- Arrange the tree's
// locked-branch drag (a person/source dragged with its whole tree). X only:
// edge shapes are offsets from each line's own midpoint, so they ride along
// unchanged. Books not yet placed (no row) are left alone.
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  const placements = (body as { placements?: unknown } | null)?.placements;
  if (!Array.isArray(placements) || placements.length === 0 || placements.length > 2000) {
    return NextResponse.json({ error: "Expected { placements: [{ book_id, x }, ...] }" }, { status: 400 });
  }
  const ids: number[] = [];
  const xs: number[] = [];
  for (const raw of placements) {
    const p = raw as Record<string, unknown>;
    if (!Number.isInteger(p.book_id) || typeof p.x !== "number" || !Number.isFinite(p.x)) {
      return NextResponse.json({ error: "Each placement needs a book_id and a finite x." }, { status: 400 });
    }
    ids.push(p.book_id as number);
    xs.push(p.x);
  }

  const { rowCount } = await pool.query(
    `update book_graph_placement p set x = v.x
     from unnest($1::int[], $2::real[]) as v(book_id, x)
     where p.book_id = v.book_id and p.user_id = $3`,
    [ids, xs, user.id]
  );
  return NextResponse.json({ updated: rowCount });
}
