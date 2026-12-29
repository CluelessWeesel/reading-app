import "server-only";
import { pool } from "@/lib/db";
import type { Capacities, QueueBook, TierBoardData, TierId, TierMove } from "./types";
import { capacitiesFromSettings } from "./tierMath";


type BoardRow = {
  book_id: number;
  tier: TierId;
  position: number;
  title: string;
  author: string | null;
  author_id: number | null;
  cover_url: string | null;
  score: number | null;
  not_for_tiering: boolean;
  read_number: number | null;
};

async function getBoard(userId: string): Promise<TierBoardData> {
  const { rows } = await pool.query<BoardRow>(
    `select bt.book_id, bt.tier, bt.position, b.title, b.author, b.author_id::int as author_id,
            b.cover_url, b.score::float8 as score, bt.not_for_tiering, b.read_number
     from book_tiers bt
     join books b on b.book_id = bt.book_id
     where bt.user_id = $1
     order by bt.tier, bt.position asc`,
    [userId]
  );
  const board: TierBoardData = { S: [], A: [], B: [], C: [], D: [], E: [], F: [], holding: [] };
  for (const r of rows) {
    board[r.tier].push({
      book_id: r.book_id,
      title: r.title,
      author: r.author,
      author_id: r.author_id,
      cover_url: r.cover_url,
      score: r.score,
      position: r.position,
      not_for_tiering: r.not_for_tiering,
      read_number: r.read_number,
    });
  }
  return board;
}

async function getSettings(userId: string): Promise<{ capacities: Capacities; fillCompleted: boolean }> {
  const { rows } = await pool.query<{ key: string; value: string }>(
    `select key, value from app_settings where user_id = $1 and key like 'tier_%'`,
    [userId]
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const capacities = capacitiesFromSettings(map);
  return { capacities, fillCompleted: map.tier_fill_completed === "true" };
}

// Ordered highest-scored first -- the opening fill wants real, judgment-
// worthy candidates reaching S/A early rather than working through the
// library in whatever order it happens to be stored. Unscored books sort
// last but are still included (skippable straight to Holding). Within a
// tied score, the order is random, not reading order -- otherwise books
// finished close together (a series binge, say) would surface back-to-back
// and bias the early placements toward whatever mood that stretch was in.
async function getUnfilledQueue(userId: string): Promise<QueueBook[]> {
  const { rows } = await pool.query<QueueBook>(
    `select b.book_id, b.title, b.author, b.cover_url, b.score::float8 as score, b.read_number
     from books b
     where b.user_id = $1 and (b.date_finished is not null or b.status = 'read')
       and not exists (select 1 from book_tiers bt where bt.book_id = b.book_id)
     order by b.score desc nulls last, random()`,
    [userId]
  );
  return rows;
}

// Latest N moves regardless of kind -- includes a book's very first entry
// onto the board (from_tier null), since "The Blade Itself entered Holding"
// is still a real, recent event worth showing.
async function getRecentMoves(userId: string, limit = 20): Promise<TierMove[]> {
  const { rows } = await pool.query<TierMove>(
    `select tm.id, tm.book_id, b.title, b.cover_url, b.read_number, tm.from_tier, tm.to_tier,
            to_char(tm.moved_at, 'YYYY-MM-DD') as moved_at, tm.note
     from tier_moves tm
     join books b on b.book_id = tm.book_id
     where tm.user_id = $2
     order by tm.moved_at desc
     limit $1`,
    [limit, userId]
  );
  return rows;
}

// Only genuine re-placements (from_tier not null) over the last year --
// the climbers/fallers panel filters this down to 6 vs 12 months client-
// side rather than re-querying, and a book's very first placement isn't a
// "climb" in the sense this panel means.
async function getReclassifications(userId: string): Promise<TierMove[]> {
  const { rows } = await pool.query<TierMove>(
    `select tm.id, tm.book_id, b.title, b.cover_url, b.read_number, tm.from_tier, tm.to_tier,
            to_char(tm.moved_at, 'YYYY-MM-DD') as moved_at, tm.note
     from tier_moves tm
     join books b on b.book_id = tm.book_id
     where tm.user_id = $1 and tm.from_tier is not null and tm.moved_at >= now() - interval '12 months'
     order by tm.moved_at desc`,
    [userId]
  );
  return rows;
}

// Everything TierBoardShell needs for one reader -- the signed-in user on
// /rankings/tiers, or a shared section's owner on /u/<handle>/tiers.
export async function getTierProps(userId: string) {
  const [board, settings] = await Promise.all([getBoard(userId), getSettings(userId)]);
  const queue = settings.fillCompleted ? [] : await getUnfilledQueue(userId);
  const [recentMoves, reclassifications] = settings.fillCompleted
    ? await Promise.all([getRecentMoves(userId), getReclassifications(userId)])
    : [[], []];
  return {
    initialBoard: board,
    capacities: settings.capacities,
    fillCompleted: settings.fillCompleted,
    initialQueue: queue,
    recentMoves,
    reclassifications,
  };
}
