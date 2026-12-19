import "server-only";
import type { PoolClient } from "pg";
import { pool } from "@/lib/db";

export const SHAREABLE_SECTIONS = ["library", "rankings", "weesels", "stats", "tbr", "tiers", "stories"] as const;
export type ShareableSection = (typeof SHAREABLE_SECTIONS)[number];

export function isShareableSection(s: string): s is ShareableSection {
  return (SHAREABLE_SECTIONS as readonly string[]).includes(s);
}

export type PublicProfile = { userId: string; handle: string; displayName: string };

export async function getProfileByHandle(handle: string): Promise<PublicProfile | null> {
  const { rows } = await pool.query<{ user_id: string; handle: string; display_name: string }>(
    `select user_id, handle, display_name from profiles where handle = $1`,
    [handle.toLowerCase()]
  );
  const r = rows[0];
  return r ? { userId: r.user_id, handle: r.handle, displayName: r.display_name } : null;
}

// Which sections an account has switched on (missing = off).
export async function getSharedSections(userId: string): Promise<Set<ShareableSection>> {
  const { rows } = await pool.query<{ section: string }>(
    `select section from profile_sharing where user_id = $1 and visible`,
    [userId]
  );
  return new Set(rows.map((r) => r.section).filter(isShareableSection));
}

// The one place visibility is decided: you can always see your own; anyone
// signed in can see a section its owner switched on. When circles arrive
// (docs/multi-user-plan.md, chunk 4 "Parked"), "anyone signed in" narrows
// to "shares a circle with the owner" -- here, and only here.
export async function canView(viewerId: string, ownerId: string, section: ShareableSection): Promise<boolean> {
  if (viewerId === ownerId) return true;
  return (await getSharedSections(ownerId)).has(section);
}

export type VisibleOwner = PublicProfile & { isMe: boolean };

// canView turned around for lists that span accounts (The Den's feed):
// every account whose `section` the viewer can see -- the viewer plus
// whoever switched it on. Narrows with circles exactly like canView.
export async function getVisibleOwners(viewerId: string, section: ShareableSection): Promise<VisibleOwner[]> {
  const { rows } = await pool.query<{ user_id: string; handle: string; display_name: string }>(
    `select p.user_id, p.handle, p.display_name
     from profiles p
     where p.user_id = $1
        or exists (select 1 from profile_sharing ps where ps.user_id = p.user_id and ps.section = $2 and ps.visible)
     order by p.display_name`,
    [viewerId, section]
  );
  return rows.map((r) => ({ userId: r.user_id, handle: r.handle, displayName: r.display_name, isMe: r.user_id === viewerId }));
}

export const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");
  return base.length >= 2 ? base : "reader";
}

// A free handle derived from a display name ("Sarah" -> "sarah", then
// "sarah-2", ...). Same rule as migration 0042's backfill.
export async function uniqueHandleFor(client: PoolClient | typeof pool, displayName: string): Promise<string> {
  const base = slugify(displayName);
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 26)}-${n}`;
    const { rowCount } = await client.query(`select 1 from profiles where handle = $1`, [candidate]);
    if (rowCount === 0) return candidate;
  }
  throw new Error("Couldn't find a free handle.");
}
