"use client";

import Link from "next/link";
import { useEffect } from "react";
import { fraunces } from "../../shared/fonts";
import { CoverThumb } from "../../shared/CoverThumb";
import { useLockBodyScroll } from "../../shared/useLockBodyScroll";
import { TIER_LABEL_CLASS } from "./tierColors";
import { ALL_TIERS } from "./types";
import type { PlaceableTier, TierBook, TierId } from "./types";

const stepClass =
  "flex-1 rounded-full border border-gold px-2 py-1.5 text-xs text-ink-warm-muted transition hover:bg-hover disabled:opacity-40";

// Opens when a book on the board is tapped: tap a tier to move it there
// (it joins the bottom), or nudge it within its own tier. Replaces drag and
// drop, which was fiddly on a laptop and unusable on a phone. Stays open
// after a move so a book can be nudged several places in a row.
export function MoveSheet({
  book,
  tier,
  index,
  tierSize,
  counts,
  capacities,
  saving,
  onMove,
  onClose,
}: {
  book: TierBook;
  tier: TierId;
  index: number;
  tierSize: number;
  counts: Record<TierId, number>;
  capacities: Record<PlaceableTier, number>;
  saving: boolean;
  onMove: (toTier: TierId, toIndex: number) => void;
  onClose: () => void;
}) {
  useLockBodyScroll();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const last = tierSize - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-t-2xl border border-gold bg-surface-1 p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <CoverThumb title={book.title} coverUrl={book.cover_url} readNumber={book.read_number} className="aspect-[2/3] w-14 shrink-0 shadow-sm" />
          <div className="min-w-0 flex-1">
            <h2 className={`${fraunces.className} text-base font-semibold leading-snug text-ink-warm`}>{book.title}</h2>
            <p className="text-xs text-ink-warm-faint">
              {book.author}
              {book.score != null ? ` · ${book.score.toFixed(2)}` : ""}
            </p>
            <p className="mt-1 text-xs text-ink-warm-faint">
              In <span className={`font-semibold ${TIER_LABEL_CLASS[tier]}`}>{tier === "holding" ? "Holding" : tier}</span> ·{" "}
              {index + 1} of {tierSize}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-lg leading-none text-ink-warm-faint hover:text-ink-warm">
            ×
          </button>
        </div>

        <p className="mb-1.5 mt-4 text-xs text-ink-warm-faint">Move to</p>
        <div className="grid grid-cols-4 gap-1.5">
          {ALL_TIERS.map((t) => {
            const here = t === tier;
            const capacity = t === "holding" ? null : capacities[t];
            const full = capacity != null && counts[t] >= capacity;
            return (
              <button
                key={t}
                type="button"
                disabled={here || saving}
                onClick={() => onMove(t, counts[t])}
                className={`flex flex-col items-center rounded-xl border py-2 transition ${
                  here ? "border-accent bg-accent/10" : "border-gold hover:bg-hover"
                } disabled:cursor-default ${saving && !here ? "opacity-50" : ""}`}
              >
                <span className={`${fraunces.className} text-base font-semibold ${TIER_LABEL_CLASS[t]}`}>
                  {t === "holding" ? "Hold" : t}
                </span>
                <span className={`text-[10px] ${full && !here ? "text-accent-coral" : "text-ink-warm-faint"}`}>
                  {here ? "here" : capacity == null ? `${counts[t]}` : full ? "full" : `${capacity - counts[t]} left`}
                </span>
              </button>
            );
          })}
        </div>

        {tierSize > 1 && (
          <>
            <p className="mb-1.5 mt-4 text-xs text-ink-warm-faint">Within {tier === "holding" ? "Holding" : tier}</p>
            <div className="flex gap-1.5">
              <button type="button" className={stepClass} disabled={saving || index === 0} onClick={() => onMove(tier, 0)}>
                Top
              </button>
              <button type="button" className={stepClass} disabled={saving || index === 0} onClick={() => onMove(tier, index - 1)}>
                ↑ Up
              </button>
              <button type="button" className={stepClass} disabled={saving || index === last} onClick={() => onMove(tier, index + 1)}>
                ↓ Down
              </button>
              <button type="button" className={stepClass} disabled={saving || index === last} onClick={() => onMove(tier, last)}>
                Bottom
              </button>
            </div>
          </>
        )}

        <Link
          href={`/books/${book.book_id}`}
          className="mt-4 block text-center text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
        >
          Open the book
        </Link>
      </div>
    </div>
  );
}
