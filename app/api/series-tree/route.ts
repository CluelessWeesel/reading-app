import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSeriesTreeData } from "@/app/rankings/seriesData";

// Sets (or clears, with parent null) which series a series sits under in
// the shared family tree. Anyone can change a link in a family they have
// books in; a locked link only the admin can change. New and changed links
// are stamped with who set them, for the admin's review list.
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await request.json().catch(() => null);
  const { series, parent } = (body ?? {}) as Record<string, unknown>;
  const child = typeof series === "string" ? series.trim() : "";
  const parentName = typeof parent === "string" ? parent.trim() : null;
  if (!child || (parent != null && !parentName)) {
    return NextResponse.json({ error: "Pick a series, and the series it belongs under." }, { status: 400 });
  }
  if (parentName && parentName.toLowerCase() === child.toLowerCase()) {
    return NextResponse.json({ error: "A series can't sit under itself." }, { status: 400 });
  }

  if (!user.isAdmin) {
    const { options } = await getSeriesTreeData(user.id);
    if (!options.includes(child)) {
      return NextResponse.json({ error: "You can only place series you've read from." }, { status: 403 });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: links } = await client.query<{ series: string; parent_series: string | null; locked: boolean }>(
      `select series, parent_series, locked from series for update`
    );
    const existing = links.find((l) => l.series === child);
    if (existing?.locked && !user.isAdmin) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "That link is locked." }, { status: 403 });
    }

    if (parentName) {
      // No loops: walking up from the new parent must never reach the child.
      const parentOf = new Map(links.map((l) => [l.series, l.parent_series]));
      let cur: string | null | undefined = parentName;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        if (cur === child) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: `${parentName} already sits under ${child}.` }, { status: 400 });
        }
        seen.add(cur);
        cur = parentOf.get(cur);
      }
      await client.query(
        `insert into series (series, parent_series, set_by, set_at) values ($1, $2, $3, now())
         on conflict (series) do update set parent_series = excluded.parent_series, set_by = excluded.set_by, set_at = now()`,
        [child, parentName, user.id]
      );
    } else {
      await client.query(`delete from series where series = $1`, [child]);
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return NextResponse.json({ error: "Couldn't save that." }, { status: 500 });
  } finally {
    client.release();
  }
}
