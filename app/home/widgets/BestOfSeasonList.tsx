"use client";

import { useState } from "react";
import Link from "next/link";
import { SEASON_WINDOWS, type SeasonPick, type SeasonWindow } from "../seasonMath";
import { SeasonToggle } from "./SeasonToggle";

const WINDOW_OPTIONS = SEASON_WINDOWS.map((w) => ({ value: w, label: `${w}mo` }));

export function BestOfSeasonList({ byWindow }: { byWindow: Record<SeasonWindow, SeasonPick[] | null> }) {
  const [window, setWindow] = useState<SeasonWindow>("3");
  const picks = byWindow[window];

  return (
    <>
      <div className="mb-2">
        <SeasonToggle options={WINDOW_OPTIONS} value={window} onChange={setWindow} activeClass="bg-accent-amber" />
      </div>
      {!picks ? (
        <p className="text-xs text-ink-warm-faint">Nothing scored in this stretch.</p>
      ) : (
        <>
          <Link href={`/books/${picks[0].bookId}`} className="block truncate text-sm font-medium text-ink-warm hover:underline">
            {picks[0].title}
          </Link>
          <p className="mb-2 truncate text-xs text-ink-warm-faint">
            {picks[0].score.toFixed(1)}
            {picks[0].author ? ` · ${picks[0].author}` : ""}
          </p>
          <ul className="space-y-0.5">
            {picks.slice(1).map((p) => (
              <li key={p.bookId} className="truncate text-xs text-ink-warm-faint">
                <Link href={`/books/${p.bookId}`} className="text-ink-warm hover:underline">
                  {p.title}
                </Link>{" "}
                · {p.score.toFixed(1)}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
