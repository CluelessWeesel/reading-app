import Link from "next/link";
import { fraunces } from "../shared/fonts";
import type { AdjustmentEvent, AdjustmentWindowData } from "./types";

function formatVal(kind: "rank" | "score", v: number | null): string {
  if (v == null) return kind === "rank" ? "unranked" : "no score";
  return kind === "rank" ? `#${v}` : v.toFixed(1);
}

function formatTimestamp(iso: string): string {
  const [datePart, timePart] = iso.split("T");
  return `${datePart} ${timePart?.slice(0, 5) ?? ""}`.trim();
}

// A book counts once however many times it's adjusted (adjustmentBudget.ts),
// so it's shown once: where its rank and score started and ended up across
// all its changes, and the reason(s) given. Newest-adjusted book first.
type BookAdjustment = {
  book_id: number;
  title: string;
  rank: { from: number | null; to: number | null } | null;
  score: { from: number | null; to: number | null } | null;
  reasons: string[];
  lastChanged: string;
};

function combineByBook(events: AdjustmentEvent[]): BookAdjustment[] {
  const byBook = new Map<number, BookAdjustment>();
  const oldestFirst = [...events].sort((a, b) => a.changed_at.localeCompare(b.changed_at));
  for (const e of oldestFirst) {
    const entry = byBook.get(e.book_id) ?? { book_id: e.book_id, title: e.title, rank: null, score: null, reasons: [], lastChanged: e.changed_at };
    const change = entry[e.kind];
    entry[e.kind] = change ? { from: change.from, to: e.new_val } : { from: e.old_val, to: e.new_val };
    if (!entry.reasons.includes(e.reason)) entry.reasons.push(e.reason);
    entry.lastChanged = e.changed_at;
    byBook.set(e.book_id, entry);
  }
  return [...byBook.values()].sort((a, b) => b.lastChanged.localeCompare(a.lastChanged));
}

export function AdjustmentWindowPanel({ data }: { data: AdjustmentWindowData }) {
  const { year, isOpen, usedCount, limit, events } = data;
  const books = combineByBook(events);

  return (
    <div className="mb-4 rounded-xl border border-gold bg-surface-1 p-4">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 className={`${fraunces.className} text-sm font-semibold text-ink-warm`}>
          Adjustment window · {year}
        </h2>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-medium ${
            isOpen ? "border-accent bg-accent/10 text-ink-warm" : "border-gold text-ink-warm-faint"
          }`}
        >
          {isOpen ? `${usedCount} of ${limit} changes used` : `${usedCount} of ${limit} used · closed`}
        </span>
      </div>

      {!isOpen && (
        <p className="mb-2 text-xs text-ink-warm-faint">
          This window has closed. Shown here read-only -- drag a row or edit a score on this year outside the
          window and you&apos;ll be asked to confirm it&apos;s an unusual, untracked edit.
        </p>
      )}

      {books.length === 0 ? (
        <p className="text-sm text-ink-warm-faint">No adjustments logged for {year} yet.</p>
      ) : (
        <ul className="divide-y divide-gold">
          {books.map((b) => (
            <li key={b.book_id} className="py-2 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <Link href={`/books/${b.book_id}`} className="font-medium text-ink-warm hover:underline">
                  {b.title}
                </Link>
                <span className="text-xs text-ink-warm-faint">{formatTimestamp(b.lastChanged)}</span>
              </div>
              <p className="text-xs text-ink-warm-faint">
                {[
                  b.rank && `Rank: ${formatVal("rank", b.rank.from)} → ${formatVal("rank", b.rank.to)}`,
                  b.score && `Score: ${formatVal("score", b.score.from)} → ${formatVal("score", b.score.to)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {" · "}
                <span className="italic">{b.reasons.join(" / ")}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
