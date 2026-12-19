"use client";

import Link from "next/link";
import { useState } from "react";
import { CoverThumb } from "@/app/shared/CoverThumb";
import { StarRating } from "@/app/library/StarRating";
import type { BothRead } from "../../overlapMath";

const SORTS = [
  { key: "recent", label: "Recent" },
  { key: "fights", label: "Biggest disagreements" },
  { key: "sync", label: "In sync" },
] as const;
type Sort = (typeof SORTS)[number]["key"];

const SHOWN = 10;

function gap(b: BothRead): number | null {
  return b.myScore != null && b.theirScore != null ? b.myScore - b.theirScore : null;
}

export function RatedSideBySide({ books, them }: { books: BothRead[]; them: string }) {
  const [sort, setSort] = useState<Sort>("recent");
  const [all, setAll] = useState(false);

  const rated = books.filter((b) => gap(b) != null);
  const sorted =
    sort === "recent"
      ? books
      : sort === "fights"
        ? [...rated].sort((a, b) => Math.abs(gap(b)!) - Math.abs(gap(a)!))
        : [...rated].sort((a, b) => Math.abs(gap(a)!) - Math.abs(gap(b)!) || (b.myScore ?? 0) - (a.myScore ?? 0));
  const shown = all ? sorted : sorted.slice(0, SHOWN);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {SORTS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSort(s.key)}
            className={`rounded-full border px-3 py-0.5 text-xs ${
              sort === s.key ? "border-accent bg-accent text-on-accent" : "border-gold bg-surface-2 text-ink-warm-muted hover:text-ink-warm"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="mb-1 grid grid-cols-[1fr_auto_auto_2.5rem] items-center gap-3 px-1 text-[10px] font-semibold uppercase tracking-wide text-ink-warm-faint">
        <span>Book</span>
        <span className="w-[4.6rem] text-accent-blue">You</span>
        <span className="w-[4.6rem] text-accent-coral">{them}</span>
        <span className="text-right">Gap</span>
      </div>
      <ul className="divide-y divide-gold">
        {shown.map((b) => {
          const g = gap(b);
          return (
            <li key={b.myBookId} className="grid grid-cols-[1fr_auto_auto_2.5rem] items-center gap-3 px-1 py-2">
              <div className="flex min-w-0 items-center gap-3">
                <CoverThumb title={b.title} coverUrl={b.coverUrl} className="aspect-[2/3] w-8 shadow-sm" />
                <div className="min-w-0">
                  <Link href={`/books/${b.myBookId}`} className="block truncate text-sm font-medium text-ink-warm hover:underline">
                    {b.title}
                  </Link>
                  {b.author && <p className="truncate text-xs text-ink-warm-faint">{b.author}</p>}
                </div>
              </div>
              <span className="w-[4.6rem] text-xs">
                <StarRating score={b.myScore} />
              </span>
              <span className="w-[4.6rem] text-xs">
                <StarRating score={b.theirScore} />
              </span>
              <span
                className={`text-right text-xs font-semibold tabular-nums ${
                  g == null ? "text-ink-warm-faint" : g === 0 ? "text-accent-green" : Math.abs(g) >= 1.5 ? "text-accent-coral" : "text-ink-warm-muted"
                }`}
              >
                {g == null ? "--" : g === 0 ? "=" : `${g > 0 ? "+" : "−"}${Math.abs(g).toFixed(1)}`}
              </span>
            </li>
          );
        })}
      </ul>
      {sorted.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </button>
      )}
    </div>
  );
}
