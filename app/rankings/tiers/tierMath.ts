import type { Capacities, PlaceableTier, TierBoardData } from "./types";
import { ALL_TIERS, PLACEABLE_TIERS } from "./types";

// Percent of the board each tier may hold when an account hasn't saved its
// own split (a brand-new account) -- the owner's original bell curve.
const DEFAULT_CAPACITY_PERCENT: Capacities = { S: 5, A: 10, B: 20, C: 35, D: 10, E: 10, F: 10 };

// Reads each tier's percent from app_settings' tier_capacity_<tier> keys,
// falling back to the default split for any that aren't set.
export function capacitiesFromSettings(settings: Record<string, string>): Capacities {
  const capacities = {} as Capacities;
  for (const tier of PLACEABLE_TIERS) {
    const saved = settings[`tier_capacity_${tier.toLowerCase()}`];
    capacities[tier] = saved != null ? Number(saved) : DEFAULT_CAPACITY_PERCENT[tier];
  }
  return capacities;
}

// Capacity is a share of the total number of books on the board, not a
// fixed count. That is what makes the board scale as the library grows.
//
// Normal rounding (a tier gets the extra slot once it's at least halfway
// to it). Rounding every tier up gave up to one spare slot per tier, which
// piled up into far more open room than books waiting; computeCapacities
// below still guarantees at least one slot per book.
export function capacityFor(percent: number, totalPlacedBooks: number): number {
  return Math.round((percent / 100) * totalPlacedBooks);
}

// Every book on the board, Holding included -- except ones marked not for
// tiering, which sit in Holding without counting toward the board's size.
// FillFlow.tsx uses this for its progress bar.
export function totalPlacedFromBoard(board: TierBoardData): number {
  return ALL_TIERS.reduce((sum, tier) => sum + board[tier].filter((b) => !b.not_for_tiering).length, 0);
}

// Now also counts Holding. Before, Holding books were left out, so a full
// board could never grow, because a tier only gains a slot when the total
// goes up and the total only went up when a book was placed. Counting
// Holding means each book you read opens its share of new slots straight
// away. The name is kept so no other file needs to change.
export function totalJudgedFromBoard(board: TierBoardData): number {
  return totalPlacedFromBoard(board);
}

// Works out every placeable tier's capacity together, because the
// guarantee below needs to see all of them at once. Any shortfall is given
// to the tiers with the largest fractional remainder first.
export function computeCapacities(capacities: Capacities, total: number): Record<PlaceableTier, number> {
  const raw = PLACEABLE_TIERS.map((tier) => {
    const exact = (capacities[tier] / 100) * total;
    const rounded = capacityFor(capacities[tier], total);
    // How close it came to one more slot (rounded down ones only matter).
    return { tier, remainder: exact - Math.floor(exact), rounded };
  });

  const result = {} as Record<PlaceableTier, number>;
  for (const r of raw) result[r.tier] = r.rounded;

  const shortfall = total - raw.reduce((sum, r) => sum + r.rounded, 0);
  if (shortfall > 0) {
    const byRemainderDesc = [...raw].sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < shortfall; i++) {
      result[byRemainderDesc[i % byRemainderDesc.length].tier] += 1;
    }
  }

  return result;
}

export function capacitiesFromBoard(capacities: Capacities, board: TierBoardData): Record<PlaceableTier, number> {
  return computeCapacities(capacities, totalJudgedFromBoard(board));
}

export function isTierFull(tier: PlaceableTier, board: TierBoardData, capacities: Capacities): boolean {
  const capacity = computeCapacities(capacities, totalJudgedFromBoard(board))[tier];
  return board[tier].length >= capacity;
}
