"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fraunces } from "../../shared/fonts";
import { CoverThumb } from "../../shared/CoverThumb";
import { computeCapacities, totalJudgedFromBoard } from "./tierMath";
import { SwapPicker } from "./SwapPicker";
import { MoveSheet } from "./MoveSheet";
import { TIER_LABEL_CLASS } from "./tierColors";
import { ALL_TIERS } from "./types";
import type { Capacities, TierBoardData, TierBook, TierId } from "./types";
import { useReadOnly } from "../../shared/ReadOnlyContext";

type PendingSwap = {
  bookId: number;
  fromTier: TierId;
  title: string;
  toTier: TierId;
  toIndex: number;
  tier: TierId;
  capacity: number;
};

// Flattens every tier into a single book_id lookup -- the server's
// response only ever carries book_id ordering (see the route's own
// comment on why), so reconstructing full display data after a move means
// mapping each returned id back to whichever TierBook this component
// already knows, from before the move.
function bookLookup(board: TierBoardData): Map<number, TierBook> {
  const map = new Map<number, TierBook>();
  for (const tier of ALL_TIERS) for (const book of board[tier]) map.set(book.book_id, book);
  return map;
}

export function TierBoard({
  initialBoard,
  capacities,
}: {
  initialBoard: TierBoardData;
  capacities: Capacities;
}) {
  const readOnly = useReadOnly();
  const router = useRouter();
  const [board, setBoard] = useState(initialBoard);
  // The book whose move panel is open (tapping a book opens it).
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredBook, setHoveredBook] = useState<TierBook | null>(null);
  const [pendingSwap, setPendingSwap] = useState<PendingSwap | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Computed together, not per-tier -- computeCapacities' guarantee that
  // capacities always sum to at least the judged total only holds when all
  // seven tiers are derived from the same call.
  const tierCapacities = useMemo(
    () => computeCapacities(capacities, totalJudgedFromBoard(board)),
    [capacities, board]
  );

  // Holding only: a book you'll never tier stays visible here but stops
  // counting toward the board's size, so it doesn't hold a slot open.
  async function setNotForTiering(bookId: number, value: boolean) {
    setError(null);
    const flip = (v: boolean) =>
      setBoard((prev) => ({ ...prev, holding: prev.holding.map((b) => (b.book_id === bookId ? { ...b, not_for_tiering: v } : b)) }));
    flip(value);
    const res = await fetch("/api/tier-board/not-for-tiering", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book_id: bookId, not_for_tiering: value }),
    }).catch(() => null);
    if (!res?.ok) {
      flip(!value);
      setError("Couldn't save that.");
    }
  }

  const selectedTier = selectedId == null ? null : ALL_TIERS.find((t) => board[t].some((b) => b.book_id === selectedId)) ?? null;
  const selectedBook = selectedTier ? board[selectedTier].find((b) => b.book_id === selectedId) ?? null : null;
  const closeSheet = useCallback(() => setSelectedId(null), []);

  function capacityInfo(tier: Exclude<TierId, "holding">) {
    const capacity = tierCapacities[tier];
    const count = board[tier].length;
    return { capacity, count, full: count >= capacity };
  }

  async function persistPlacement(
    bookId: number,
    fromTier: TierId,
    toTier: TierId,
    toIndex: number,
    displaced?: { bookId: number; toTier: TierId }
  ): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/tier-board/place", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          book_id: bookId,
          to_tier: toTier,
          to_index: toIndex,
          from_tier_hint: fromTier,
          displaced_book_id: displaced?.bookId,
          displaced_to_tier: displaced?.toTier,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.error === "tier-full") {
        const book = findBook(board, bookId);
        if (book) {
          setPendingSwap({ bookId, fromTier, title: book.title, toTier, toIndex, tier: data.tier, capacity: data.capacity });
        }
        return false;
      }
      if (!res.ok) throw new Error(data.error || "Move failed.");

      setBoard((prev) => {
        const lookup = bookLookup(prev);
        const next: TierBoardData = { ...prev };
        for (const tier of ALL_TIERS) {
          const ids: number[] | undefined = data.order[tier];
          if (!ids) continue;
          next[tier] = ids
            .map((id: number, i: number) => {
              const known = lookup.get(id);
              // Placed into a tier = being tiered after all (the server clears it too).
              return known ? { ...known, position: i, not_for_tiering: known.not_for_tiering && tier === "holding" } : null;
            })
            .filter((b: TierBook | null): b is TierBook => b !== null);
        }
        return next;
      });
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Move failed.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function findBook(b: TierBoardData, bookId: number): TierBook | null {
    for (const tier of ALL_TIERS) {
      const found = b[tier].find((x) => x.book_id === bookId);
      if (found) return found;
    }
    return null;
  }

  // Tapping a book opens its move panel; on someone else's board (read-only)
  // it just opens the book.
  function handleTap(bookId: number) {
    if (readOnly) router.push(`/books/${bookId}`);
    else setSelectedId(bookId);
  }

  function moveSelected(toTier: TierId, toIndex: number) {
    if (selectedId == null) return;
    const fromTier = ALL_TIERS.find((t) => board[t].some((b) => b.book_id === selectedId));
    if (fromTier) persistPlacement(selectedId, fromTier, toTier, toIndex);
  }

  async function confirmSwap(displacedBookId: number, displacedToTier: TierId) {
    if (!pendingSwap) return;
    const ok = await persistPlacement(pendingSwap.bookId, pendingSwap.fromTier, pendingSwap.toTier, pendingSwap.toIndex, {
      bookId: displacedBookId,
      toTier: displacedToTier,
    });
    if (ok) setPendingSwap(null);
  }

  return (
    <div className="space-y-5">
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="min-h-[1.25rem] text-center text-xs text-ink-warm-faint">
        {hoveredBook
          ? `${hoveredBook.title}${hoveredBook.author ? ` — ${hoveredBook.author}` : ""}${
              hoveredBook.score != null ? ` · ${hoveredBook.score.toFixed(2)}` : ""
            }`
          : readOnly
            ? "Hover a cover for details · click to open"
            : "Tap a book to move it"}
      </div>

      {ALL_TIERS.map((tier) => {
        const books = board[tier];
        const isPlaceable = tier !== "holding";
        const info = isPlaceable ? capacityInfo(tier as Exclude<TierId, "holding">) : null;

        return (
          <div key={tier} className="rounded-xl border border-gold bg-surface-1 p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className={`${fraunces.className} text-lg font-semibold uppercase ${TIER_LABEL_CLASS[tier]}`}>
                {tier === "holding" ? "Holding" : tier}
              </p>
              {info && (
                <p className={`text-xs ${info.full ? "font-medium text-accent-coral" : "text-ink-warm-faint"}`}>
                  {tier} · {info.count} / {info.capacity}
                  {info.full ? " full" : ""}
                </p>
              )}
              {!isPlaceable && (
                <p className="text-xs text-ink-warm-faint">
                  {books.length} · uncapped
                  {books.some((b) => b.not_for_tiering) ? ` · ${books.filter((b) => b.not_for_tiering).length} not tiering` : ""}
                </p>
              )}
            </div>

            <div
className="flex min-h-[4.5rem] flex-wrap gap-2 rounded-lg p-1.5">
              {books.length === 0 && (
                <p className="px-2 py-4 text-xs text-ink-warm-faint">Nothing here yet.</p>
              )}
              {books.map((book) => (
                <div
                  key={book.book_id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleTap(book.book_id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleTap(book.book_id);
                    }
                  }}
                  onMouseEnter={() => setHoveredBook(book)}
                  onMouseLeave={() => setHoveredBook((prev) => (prev?.book_id === book.book_id ? null : prev))}
                  className="flex cursor-pointer select-none flex-col items-center gap-1 rounded-md"
                >
                  <CoverThumb
                    title={book.title}
                    coverUrl={book.cover_url}
                    readNumber={book.read_number}
                    className={`aspect-[2/3] w-12 shadow-sm sm:w-14 ${book.not_for_tiering ? "opacity-40 grayscale" : ""} ${
                      selectedId === book.book_id ? "ring-2 ring-accent" : ""
                    }`}
                  />
                  {tier === "holding" && !readOnly && (
                    <button
                      type="button"
                      // Its own control, not a tap on the book.
                      onClick={(e) => {
                        e.stopPropagation();
                        setNotForTiering(book.book_id, !book.not_for_tiering);
                      }}
                      title={book.not_for_tiering ? "Not counted toward the board -- click to tier it after all" : "Never going to tier this one"}
                      className="text-[10px] text-ink-warm-faint underline decoration-dotted underline-offset-2 hover:text-ink-warm"
                    >
                      {book.not_for_tiering ? "Not tiering" : "Don't tier"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {selectedBook && selectedTier && !pendingSwap && (
        <MoveSheet
          book={selectedBook}
          tier={selectedTier}
          index={board[selectedTier].findIndex((b) => b.book_id === selectedBook.book_id)}
          tierSize={board[selectedTier].length}
          counts={Object.fromEntries(ALL_TIERS.map((t) => [t, board[t].length])) as Record<TierId, number>}
          capacities={tierCapacities}
          saving={saving}
          onMove={moveSelected}
          onClose={closeSheet}
        />
      )}

      {pendingSwap && (
        <SwapPicker
          tier={pendingSwap.tier}
          current={board[pendingSwap.tier]}
          incomingTitle={pendingSwap.title}
          onConfirm={confirmSwap}
          onCancel={() => setPendingSwap(null)}
          saving={saving}
        />
      )}
    </div>
  );
}
