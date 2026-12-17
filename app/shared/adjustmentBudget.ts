import type { PoolClient } from "pg";

// A book counts once toward the 5-book cap no matter how many separate
// adjustment events (score and/or rank, one or several) touch it during
// the same year's window -- so the budget is the count of *distinct*
// book_ids across both change-log tables for that year, not a count of
// event rows. `reason is not null` is what marks a row as an adjustment
// event in the first place (see migration 0025). Scoped to one user via
// books -- each person has their own 5-book budget.
export const ADJUSTMENT_LIMIT = 5;

export async function getAdjustmentUsedBookIds(client: PoolClient, userId: string, year: number): Promise<Set<number>> {
  const { rows } = await client.query<{ book_id: number }>(
    `select rc.book_id from rank_changes rc join books b on b.book_id = rc.book_id
     where b.user_id = $1 and rc.year = $2 and rc.reason is not null
     union
     select sc.book_id from score_changes sc join books b on b.book_id = sc.book_id
     where b.user_id = $1 and sc.year = $2 and sc.reason is not null`,
    [userId, year]
  );
  return new Set(rows.map((r) => r.book_id));
}
