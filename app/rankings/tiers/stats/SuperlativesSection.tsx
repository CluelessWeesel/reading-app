"use client";

import { useMemo } from "react";
import { RecordCard } from "@/app/stats/RecordCard";
import {
  biggestFaller,
  fastestRiser,
  heldEveryTier,
  highestScoredInHolding,
  longestInF,
  longestServingS,
  mostMoved,
  mostOverrated,
  mostRecentEviction,
  mostUnderrated,
  newestToS,
  sTierAuthor,
} from "./superlativesMath";
import type { TierMoveFull, TierStatBook } from "./types";

export function SuperlativesSection({ books, moves, today }: { books: TierStatBook[]; moves: TierMoveFull[]; today: string }) {
  const records = useMemo(
    () => [
      { label: "Longest-serving S", description: "The S-tier book that's held its spot the longest -- counted from when you finished it, or from when it was moved up into S.", result: longestServingS(books, moves, today) },
      { label: "Fastest riser", description: "The single biggest jump in one move, not a cumulative climb.", result: fastestRiser(moves) },
      { label: "Held every tier", description: "A book that's visited all seven placeable tiers at some point.", result: heldEveryTier(moves) },
      { label: "Most recent eviction", description: "The latest book bumped out of S or A when capacity forced a choice.", result: mostRecentEviction(moves) },
      { label: "Highest score in Holding", description: "The best-scored book that still hasn't been judged onto the board.", result: highestScoredInHolding(books) },
      { label: "Biggest faller", description: "The single biggest drop in one move.", result: biggestFaller(moves) },
      { label: "Most moved", description: "The book that's changed tier the most times.", result: mostMoved(moves) },
      { label: "Longest in F", description: "The F-tier book that's been stuck at the bottom the longest.", result: longestInF(books, moves, today) },
      { label: "Newest to S", description: "The most recent book to make it into S.", result: newestToS(books, moves, today) },
      { label: "Most underrated", description: "Ranked far higher on the board than its score suggests.", result: mostUnderrated(books) },
      { label: "Most overrated", description: "Scored far higher than where it ranks on the board.", result: mostOverrated(books) },
      { label: "S-tier author", description: "The author with the most books in S.", result: sTierAuthor(books) },
    ],
    [books, moves, today]
  );

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {records.map((r) => (
        <RecordCard key={r.label} label={r.label} description={r.description} current={r.result} />
      ))}
    </div>
  );
}
