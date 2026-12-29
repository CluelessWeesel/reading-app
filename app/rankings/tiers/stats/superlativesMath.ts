import { daysBetweenInclusive } from "@/app/shared/isoDate";
import type { RecordResult } from "@/app/stats/recordsMath";
import { TIER_ORDER } from "../movementMath";
import { PLACEABLE_TIERS } from "../types";
import type { TierId } from "../types";
import { tierLabel } from "../tierColors";
import { computeEvictions } from "./movementStatsMath";
import type { TierMoveFull, TierStatBook } from "./types";

const NO: RecordResult = { ok: false };

function bookResult(book: TierStatBook, value: string, when?: string): RecordResult {
  return { ok: true, holder: book.title, holderHref: `/books/${book.book_id}`, value, when };
}

// When a book's time in its current tier began, as if the board had always
// existed: each book counts as placed in its tier the day it was finished,
// unless a real move between tiers (not a first placement out of Holding)
// put it there later. The Holding entries keep their own dates in the
// history -- they just don't restart the clock.
function inTierSince(book: TierStatBook, moves: TierMoveFull[]): string {
  const into = moves.filter(
    (m) => m.book_id === book.book_id && m.to_tier === book.tier && m.from_tier != null && m.from_tier !== "holding"
  );
  const moved = into.length > 0 ? into[into.length - 1].moved_at.slice(0, 10) : null;
  const finished = book.date_finished ?? book.placed_at.slice(0, 10);
  return moved && moved > finished ? moved : finished;
}

function longestServing(tier: TierId, books: TierStatBook[], moves: TierMoveFull[], today: string): RecordResult {
  const inTier = books.filter((b) => b.tier === tier);
  if (inTier.length === 0) return NO;
  const oldest = inTier.map((b) => ({ book: b, since: inTierSince(b, moves) })).reduce((a, b) => (b.since < a.since ? b : a));
  const days = daysBetweenInclusive(oldest.since, today);
  return bookResult(oldest.book, `${days.toLocaleString()} days in ${tierLabel(tier)}`, oldest.since);
}

export function longestServingS(books: TierStatBook[], moves: TierMoveFull[], today: string): RecordResult {
  return longestServing("S", books, moves, today);
}

export function longestInF(books: TierStatBook[], moves: TierMoveFull[], today: string): RecordResult {
  return longestServing("F", books, moves, today);
}

// The S book whose time in S began most recently.
export function newestToS(books: TierStatBook[], moves: TierMoveFull[], today: string): RecordResult {
  const s = books.filter((b) => b.tier === "S");
  if (s.length === 0) return NO;
  const newest = s.map((b) => ({ book: b, since: inTierSince(b, moves) })).reduce((a, b) => (b.since > a.since ? b : a));
  const days = daysBetweenInclusive(newest.since, today);
  return bookResult(newest.book, `${days.toLocaleString()} day${days === 1 ? "" : "s"} in S`, newest.since);
}

// Real moves between tiers only -- Holding isn't on the tier scale.
function reclassifications(moves: TierMoveFull[]): TierMoveFull[] {
  return moves.filter((m) => m.from_tier != null && m.from_tier !== "holding" && m.to_tier !== "holding");
}

// The biggest single drop in one move -- Fastest riser's opposite.
export function biggestFaller(moves: TierMoveFull[]): RecordResult {
  const drops = reclassifications(moves).map((m) => ({ move: m, delta: TIER_ORDER[m.to_tier] - TIER_ORDER[m.from_tier as TierId] }));
  if (drops.length === 0) return NO;
  const worst = drops.reduce((a, b) => (b.delta < a.delta ? b : a));
  if (worst.delta >= 0) return NO;
  return {
    ok: true,
    holder: worst.move.title,
    holderHref: `/books/${worst.move.book_id}`,
    value: `${tierLabel(worst.move.from_tier as TierId)} → ${tierLabel(worst.move.to_tier)}`,
    when: worst.move.moved_at.slice(0, 10),
  };
}

// The book that's changed tier the most times.
export function mostMoved(moves: TierMoveFull[]): RecordResult {
  const counts = new Map<number, { move: TierMoveFull; n: number }>();
  for (const m of reclassifications(moves)) {
    const c = counts.get(m.book_id) ?? { move: m, n: 0 };
    c.n++;
    counts.set(m.book_id, c);
  }
  if (counts.size === 0) return NO;
  const top = [...counts.values()].reduce((a, b) => (b.n > a.n ? b : a));
  return { ok: true, holder: top.move.title, holderHref: `/books/${top.move.book_id}`, value: `${top.n} move${top.n === 1 ? "" : "s"}` };
}

// Score vs tier, both put on a 0-1 scale (score 0.5-5, tier F-S): how far a
// book's tier sits above (underrated by its score) or below (overrated) it.
function scoreTierGap(book: TierStatBook): number | null {
  if (book.score == null || book.tier === "holding") return null;
  const tiers = PLACEABLE_TIERS.map((t) => TIER_ORDER[t]);
  const lo = Math.min(...tiers);
  const hi = Math.max(...tiers);
  const tierPos = (TIER_ORDER[book.tier] - lo) / (hi - lo);
  const scorePos = (book.score - 0.5) / 4.5;
  return tierPos - scorePos;
}

function extremeGap(books: TierStatBook[], sign: 1 | -1): RecordResult {
  const gaps = books.flatMap((b) => {
    const g = scoreTierGap(b);
    return g == null ? [] : [{ book: b, g: g * sign }];
  });
  if (gaps.length === 0) return NO;
  const top = gaps.reduce((a, b) => (b.g > a.g ? b : a));
  if (top.g <= 0) return NO;
  return bookResult(top.book, `${(top.book.score as number).toFixed(1)} score, ${tierLabel(top.book.tier)} tier`);
}

// Ranked far higher than its score says.
export function mostUnderrated(books: TierStatBook[]): RecordResult {
  return extremeGap(books, 1);
}

// Scored far higher than where it ranks.
export function mostOverrated(books: TierStatBook[]): RecordResult {
  return extremeGap(books, -1);
}

// The author with the most books in S (ties go alphabetically).
export function sTierAuthor(books: TierStatBook[]): RecordResult {
  const counts = new Map<string, { n: number; authorId: number | null }>();
  for (const b of books) {
    if (b.tier !== "S" || !b.author) continue;
    const c = counts.get(b.author) ?? { n: 0, authorId: b.author_id };
    c.n++;
    counts.set(b.author, c);
  }
  if (counts.size === 0) return NO;
  const [name, top] = [...counts].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))[0];
  return {
    ok: true,
    holder: name,
    holderHref: top.authorId != null ? `/authors/${top.authorId}` : undefined,
    value: `${top.n} book${top.n === 1 ? "" : "s"} in S`,
  };
}

// Biggest single-move jump, not a cumulative climb across several moves.
// Holding is excluded on both ends -- it isn't part of the tier scale, so
// "Holding -> S" shouldn't win this by default just because holding sits
// below every real tier in TIER_ORDER's own bookkeeping.
export function fastestRiser(moves: TierMoveFull[]): RecordResult {
  const moved = reclassifications(moves);
  if (moved.length === 0) return NO;
  const withDelta = moved.map((m) => ({
    move: m,
    delta: TIER_ORDER[m.to_tier] - TIER_ORDER[m.from_tier as TierId],
  }));
  const best = withDelta.reduce((a, b) => (b.delta > a.delta ? b : a));
  if (best.delta <= 0) return NO;
  return {
    ok: true,
    holder: best.move.title,
    holderHref: `/books/${best.move.book_id}`,
    value: `${tierLabel(best.move.from_tier as TierId)} → ${tierLabel(best.move.to_tier)} (+${best.delta})`,
    when: best.move.moved_at.slice(0, 10),
  };
}

// A book whose distinct set of tiers ever visited (from_tier ∪ to_tier
// across its whole history, including its first entry) covers all seven
// placeable tiers -- almost certainly returns "not enough data yet" in
// practice, which RecordCard already renders gracefully.
export function heldEveryTier(moves: TierMoveFull[]): RecordResult {
  const tiersByBook = new Map<number, Set<TierId>>();
  for (const m of moves) {
    const set = tiersByBook.get(m.book_id) ?? new Set<TierId>();
    if (m.from_tier) set.add(m.from_tier);
    set.add(m.to_tier);
    tiersByBook.set(m.book_id, set);
  }
  for (const [bookId, tiers] of tiersByBook) {
    if (!PLACEABLE_TIERS.every((t) => tiers.has(t))) continue;
    const move = moves.find((m) => m.book_id === bookId);
    if (!move) continue;
    return { ok: true, holder: move.title, holderHref: `/books/${bookId}`, value: "visited every placeable tier" };
  }
  return NO;
}

export function mostRecentEviction(moves: TierMoveFull[]): RecordResult {
  const evictions = computeEvictions(moves);
  if (evictions.length === 0) return NO;
  const e = evictions[0];
  return {
    ok: true,
    holder: e.evictedTitle,
    holderHref: `/books/${e.evictedBookId}`,
    value: `${tierLabel(e.fromTier)} → ${tierLabel(e.toTier)}`,
    when: e.movedAt.slice(0, 10),
  };
}

export function highestScoredInHolding(books: TierStatBook[]): RecordResult {
  // Books marked not for tiering aren't waiting to be judged.
  const holding = books.filter((b) => b.tier === "holding" && b.score != null && !b.not_for_tiering);
  if (holding.length === 0) return NO;
  const best = holding.reduce((a, b) => ((b.score as number) > (a.score as number) ? b : a));
  return bookResult(best, (best.score as number).toFixed(2));
}
