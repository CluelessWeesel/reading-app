"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fraunces } from "../shared/fonts";
import { STATUS_FLAGS } from "./types";
import type { SeriesListName, SeriesRankedRow, StatusFlag } from "./types";
import { OwnerLink, useReadOnly } from "../shared/ReadOnlyContext";

const ROW_HEIGHT = 48; // px -- matches the h-12 row class; drag math assumes fixed-height rows

const STATUS_STYLE: Record<StatusFlag, { tag: string; className: string }> = {
  Complete: { tag: "C", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  "Not Complete": { tag: "NC", className: "border-gold bg-hairline text-ink-warm-faint" },
  Unpublished: { tag: "U", className: "border-accent/40 bg-accent/10 text-ink-warm-muted" },
};

function EyeIcon() {
  return (
    <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function nextStatus(current: StatusFlag): StatusFlag {
  const idx = STATUS_FLAGS.indexOf(current);
  return STATUS_FLAGS[(idx + 1) % STATUS_FLAGS.length];
}

type DragState = { id: string; startIndex: number; currentIndex: number; offsetY: number };

// A row is a series AND which read of it ("ACOTAR — read #2" is its own row).
const rowId = (r: Pick<SeriesRankedRow, "series" | "read_number">) => `${r.series}\u0000${r.read_number}`;
const rowLabel = (r: Pick<SeriesRankedRow, "series" | "read_number">) =>
  r.read_number > 1 ? `${r.series} — read #${r.read_number}` : r.series;

// See RankingsView.tsx's identical helper -- while dragging, rows the
// dragged item is currently passing over visually slide out of the way by
// one row-height.
function rowShift(index: number, drag: DragState | null): number {
  if (!drag || index === drag.startIndex) return 0;
  const { startIndex, currentIndex } = drag;
  if (currentIndex > startIndex) return index > startIndex && index <= currentIndex ? -1 : 0;
  if (currentIndex < startIndex) return index >= currentIndex && index < startIndex ? 1 : 0;
  return 0;
}

export function SeriesRankingsView({
  listName,
  initialRows,
}: {
  listName: SeriesListName;
  initialRows: SeriesRankedRow[];
}) {
  const readOnly = useReadOnly();
  const router = useRouter();
  // Hidden series sit below the ranked ones (seriesData.ts keeps them last),
  // so the ranked rows are a prefix and drag positions still equal ranks.
  const [rows, setRows] = useState(() => initialRows.filter((r) => !r.hidden));
  const hiddenRows = initialRows.filter((r) => r.hidden);
  const [hiding, setHiding] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusSaving, setStatusSaving] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const DEFAULT_VISIBLE = 10;
  const visibleRows = showAll ? rows : rows.slice(0, DEFAULT_VISIBLE);

  function handlePointerDown(e: React.PointerEvent, row: SeriesRankedRow, index: number) {
    e.preventDefault();
    const startClientY = e.clientY;
    const gesture = { startIndex: index, currentIndex: index };
    const id = rowId(row);
    setDrag({ id, startIndex: index, currentIndex: index, offsetY: 0 });

    function onMove(ev: PointerEvent) {
      const deltaY = ev.clientY - startClientY;
      const rawIndex = gesture.startIndex + Math.round(deltaY / ROW_HEIGHT);
      const clamped = Math.max(0, Math.min(visibleRows.length - 1, rawIndex));
      gesture.currentIndex = clamped;
      setDrag({ id, startIndex: gesture.startIndex, currentIndex: clamped, offsetY: deltaY });
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDrag(null);
      commitDrag(row, gesture.startIndex, gesture.currentIndex);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function commitDrag(row: SeriesRankedRow, startIndex: number, currentIndex: number) {
    if (startIndex === currentIndex) return;
    const newRank = currentIndex + 1;

    setRows((prev) => {
      const reordered = [...prev];
      const [moved] = reordered.splice(startIndex, 1);
      reordered.splice(currentIndex, 0, moved);
      return reordered.map((r, i) => ({ ...r, rank: i + 1 }));
    });

    function revert() {
      setRows((prev) => {
        const reverted = [...prev];
        const [moved] = reverted.splice(currentIndex, 1);
        reverted.splice(startIndex, 0, moved);
        return reverted.map((r, i) => ({ ...r, rank: i + 1 }));
      });
    }

    fetch("/api/series-rankings/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ list_name: listName, series: row.series, read_number: row.read_number, rank: newRank }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Reorder failed.");
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Reorder failed.");
        revert();
      });
  }

  // Takes a series off (or back onto) this list only -- the server moves it
  // below the ranked rows and the refreshed page redraws the list and totals.
  async function setHidden(row: SeriesRankedRow, hidden: boolean) {
    setHiding(rowId(row));
    setError(null);
    try {
      const res = await fetch("/api/series-rankings/hide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ list_name: listName, series: row.series, read_number: row.read_number, hidden }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Couldn't update that.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update that.");
      setHiding(null);
    }
  }

  async function cycleStatus(row: SeriesRankedRow, current: StatusFlag) {
    const next = nextStatus(current);
    const id = rowId(row);
    setStatusSaving(id);
    setError(null);
    setRows((prev) => prev.map((r) => (rowId(r) === id ? { ...r, status_flag: next } : r)));
    try {
      const res = await fetch("/api/series-rankings/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ list_name: listName, series: row.series, read_number: row.read_number, status_flag: next }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to update status.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
      setRows((prev) => prev.map((r) => (rowId(r) === id ? { ...r, status_flag: current } : r)));
    } finally {
      setStatusSaving(null);
    }
  }

  return (
    <>
      <p className="mb-1.5 text-xs text-ink-warm-faint">{rows.length} series</p>

      {error && <p className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}

      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-warm-faint">Nothing in this list yet.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gold">
          {visibleRows.map((row, index) => {
            const isDragging = drag?.id === rowId(row);
            const shift = rowShift(index, drag);
            const translateY = isDragging ? drag!.offsetY : shift * ROW_HEIGHT;
            const status = STATUS_STYLE[row.status_flag];

            return (
              <div
                key={rowId(row)}
                style={{
                  // See RankingsView.tsx's identical comment: omitted entirely
                  // when idle so this row's content never traps content
                  // below the next sibling row inside a stacking context.
                  transform: translateY !== 0 ? `translateY(${translateY}px)` : undefined,
                  transition: isDragging ? "none" : "transform 150ms ease",
                  zIndex: isDragging ? 10 : undefined,
                  position: isDragging ? "relative" : undefined,
                }}
                className={`flex h-12 items-center gap-2 border-b border-gold bg-surface-1 px-2 last:border-0 ${
                  isDragging ? "shadow-lg" : ""
                }`}
              >
                {!readOnly && (
                  <button
                    type="button"
                    onPointerDown={(e) => handlePointerDown(e, row, index)}
                    aria-label="Drag to reorder"
                    className="touch-none select-none px-0.5 py-1 text-base leading-none text-ink-warm-faint active:cursor-grabbing"
                  >
                    ⠿
                  </button>
                )}

                <span className={`${fraunces.className} w-6 shrink-0 text-right text-base font-semibold text-ink-warm`}>
                  {index + 1}
                </span>

                <button
                  type="button"
                  onClick={() => cycleStatus(row, row.status_flag)}
                  disabled={readOnly || statusSaving === rowId(row)}
                  title={readOnly ? undefined : "Click to change status"}
                  className={`shrink-0 rounded-full border px-1 py-0.5 text-[9px] font-medium transition disabled:opacity-50 ${status.className}`}
                >
                  {status.tag}
                </button>

                <div className="min-w-0 flex-1">
                  <OwnerLink
                    href={`/library?series=${encodeURIComponent(row.series)}`}
                    className={`${fraunces.className} block truncate text-xs font-semibold text-ink-warm hover:underline`}
                  >
                    {rowLabel(row)}
                  </OwnerLink>
                  <p className="truncate text-[11px] text-ink-warm-faint">
                    {row.books_read} read{row.avg_score != null ? ` · ${row.avg_score.toFixed(2)} avg` : ""}
                  </p>
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setHidden(row, true)}
                    disabled={hiding === rowId(row)}
                    title="Hide from this list"
                    aria-label={`Hide ${rowLabel(row)} from this list`}
                    className="shrink-0 rounded-full p-1 text-ink-warm-faint transition hover:bg-hover hover:text-ink-warm disabled:opacity-40"
                  >
                    <EyeIcon />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {rows.length > DEFAULT_VISIBLE && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
        >
          {showAll ? "Show top 10" : `Show all ${rows.length}`}
        </button>
      )}

      {hiddenRows.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-ink-warm-faint hover:text-ink-warm">Hidden ({hiddenRows.length})</summary>
          <ul className="mt-1.5 divide-y divide-gold rounded-xl border border-gold">
            {hiddenRows.map((row) => (
              <li key={rowId(row)} className="flex items-center justify-between gap-2 bg-surface-1 px-3 py-1.5 text-xs">
                <span className="truncate text-ink-warm-muted">{rowLabel(row)}</span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setHidden(row, false)}
                    disabled={hiding === rowId(row)}
                    className="shrink-0 text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm disabled:opacity-40"
                  >
                    Show
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
