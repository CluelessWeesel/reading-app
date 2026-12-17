import "server-only";
import { pool } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import type { Names } from "@/app/shared/NamesContext";

// Each reader names their own library and their own yearly awards (the
// owner's are "The Weeselry" and "Weesels"), stored as library_name /
// awards_name in app_settings. awardsName is a plural noun -- it's used as
// "The Weesels", "2026 Weesels", "Weesels watch?".
const DEFAULT_AWARDS_NAME = "Book Awards";

export async function getNames(user: Pick<CurrentUser, "id" | "displayName">): Promise<Names> {
  const { rows } = await pool.query<{ key: string; value: string }>(
    `select key, value from app_settings where user_id = $1 and key in ('library_name', 'awards_name')`,
    [user.id]
  );
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value.trim()]));
  return {
    libraryName: saved.library_name || `${user.displayName}'s Library`,
    awardsName: saved.awards_name || DEFAULT_AWARDS_NAME,
  };
}

// Just the awards name, for code that only has a user id (story generation).
export async function getAwardsName(userId: string): Promise<string> {
  const { rows } = await pool.query<{ value: string }>(
    `select value from app_settings where user_id = $1 and key = 'awards_name'`,
    [userId]
  );
  return rows[0]?.value.trim() || DEFAULT_AWARDS_NAME;
}
