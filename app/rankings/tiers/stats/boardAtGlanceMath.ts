import { computeCapacities } from "../tierMath";
import { PLACEABLE_TIERS } from "../types";
import type { Capacities, PlaceableTier } from "../types";
import type { TierStatBook } from "./types";

export type TierFullness = { tier: PlaceableTier; count: number; capacity: number; pctFull: number; full: boolean };

export type BoardAtGlance = {
  tiers: TierFullness[];
  holdingCount: number;
  totalPlaced: number;
  totalFinished: number;
};

export function computeBoardAtGlance(books: TierStatBook[], capacities: Capacities, totalFinished: number): BoardAtGlance {
  const totalPlaced = books.length; // display stat: every book_tiers row, Holding included
  const countByTier = new Map<string, number>();
  for (const b of books) countByTier.set(b.tier, (countByTier.get(b.tier) ?? 0) + 1);
  // The to-judge backlog: Holding minus books marked not for tiering.
  const holdingCount = books.filter((b) => b.tier === "holding" && !b.not_for_tiering).length;
  // Exactly the board's own total (tierMath's totalPlacedFromBoard): every
  // book on it, Holding included, minus any marked not for tiering -- so
  // "full" here always matches the board.
  const boardTotal = books.filter((b) => !b.not_for_tiering).length;

  const tierCapacities = computeCapacities(capacities, boardTotal);
  const tiers: TierFullness[] = PLACEABLE_TIERS.map((tier) => {
    const count = countByTier.get(tier) ?? 0;
    const capacity = tierCapacities[tier];
    return { tier, count, capacity, pctFull: capacity > 0 ? count / capacity : 0, full: count >= capacity };
  });

  return { tiers, holdingCount, totalPlaced, totalFinished };
}
