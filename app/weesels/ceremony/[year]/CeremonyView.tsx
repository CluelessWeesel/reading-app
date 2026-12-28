"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PreflightBoard } from "./PreflightBoard";
import { RevealStage } from "./RevealStage";
import { ClosingSummary } from "./ClosingSummary";
import type { WeeselCategory } from "../../types";
import type { AuthorOption, CategoryStatus, EligibleCandidate, WatchedSuggestion, YearFinishedBook, YearStanding } from "../types";

export type CeremonyCategoryData = {
  category: WeeselCategory;
  status: CategoryStatus;
  computedPool: EligibleCandidate[];
  watchedSuggestions: WatchedSuggestion[];
  isManualPick: boolean;
};

export function CeremonyView({
  year,
  categoryData,
  yearBooks,
  allAuthors,
  seriesReadThisYear,
  standings,
}: {
  year: number;
  categoryData: CeremonyCategoryData[];
  yearBooks: YearFinishedBook[];
  allAuthors: AuthorOption[];
  seriesReadThisYear: string[];
  standings: YearStanding[];
}) {
  const router = useRouter();
  const [viewCategoryId, setViewCategoryId] = useState<number | null>(null);

  function refresh() {
    router.refresh();
  }

  const preflightDone = categoryData.every((c) => c.status.state !== "unreviewed");

  const runningCategories = categoryData.filter(
    (c) => c.status.state === "confirmed-running" || c.status.state === "revealed"
  );

  const firstUnrevealedIndex = runningCategories.findIndex((c) => c.status.state === "confirmed-running");
  const naturalIndex = firstUnrevealedIndex === -1 ? runningCategories.length - 1 : firstUnrevealedIndex;
  const ceremonyComplete = preflightDone && runningCategories.length > 0 && firstUnrevealedIndex === -1;

  const activeIndex = useMemo(() => {
    if (viewCategoryId != null) {
      const idx = runningCategories.findIndex((c) => c.category.id === viewCategoryId);
      if (idx !== -1) return idx;
    }
    return naturalIndex;
  }, [viewCategoryId, runningCategories, naturalIndex]);

  if (!preflightDone) {
    return (
      <PreflightBoard
        year={year}
        categoryData={categoryData}
        yearBooks={yearBooks}
        allAuthors={allAuthors}
        seriesReadThisYear={seriesReadThisYear}
        onConfirmed={refresh}
      />
    );
  }

  // A category stays on screen after its reveal (viewCategoryId is pinned to
  // it) so its citation can be written; Next then moves on, and past the last
  // one it unpins to reach the closing summary.
  const viewingPinned = viewCategoryId != null && runningCategories.some((c) => c.category.id === viewCategoryId);
  if (runningCategories.length === 0 || (ceremonyComplete && !viewingPinned)) {
    return (
      <ClosingSummary
        year={year}
        runningCategories={runningCategories}
        yearBooks={yearBooks}
        standings={standings}
        onSealed={refresh}
      />
    );
  }

  const current = runningCategories[activeIndex];
  const revealedCount = runningCategories.filter((c) => c.status.state === "revealed").length;

  return (
    <RevealStage
      key={current.category.id}
      year={year}
      data={current}
      progress={{ revealed: revealedCount, total: runningCategories.length }}
      canGoBack={activeIndex > 0}
      canGoForward={activeIndex < naturalIndex || ceremonyComplete}
      onBack={() => setViewCategoryId(runningCategories[activeIndex - 1]?.category.id ?? null)}
      onForward={() => setViewCategoryId(runningCategories[activeIndex + 1]?.category.id ?? null)}
      onChanged={() => {
        setViewCategoryId(current.category.id);
        refresh();
      }}
    />
  );
}
