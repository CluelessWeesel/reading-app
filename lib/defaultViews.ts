import "server-only";
import { pool } from "@/lib/db";
import { VIEW_PAGES, viewSettingKey, type DefaultViews, type ViewChoice, type ViewPage } from "@/app/shared/defaultViews";

// The signed-in reader's choices -- also on someone else's shared pages, since
// how a list is laid out is the viewer's preference, not the owner's.
export async function getDefaultViews(userId: string): Promise<DefaultViews> {
  const { rows } = await pool.query<{ key: string; value: string }>(
    `select key, value from app_settings where user_id = $1 and key = any($2)`,
    [userId, VIEW_PAGES.map((p) => viewSettingKey(p.page))]
  );
  const set = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(
    VIEW_PAGES.map(({ page, fallback }) => {
      const v = set.get(viewSettingKey(page));
      return [page, v === "card" || v === "list" ? v : fallback];
    })
  ) as DefaultViews;
}

export async function getDefaultView(userId: string, page: ViewPage): Promise<ViewChoice> {
  return (await getDefaultViews(userId))[page];
}
