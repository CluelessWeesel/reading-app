"use client";

import { useState } from "react";
import type { Book } from "../bookTypes";
import { ShareReviewToggle } from "../ShareReviewToggle";
import { CeremonyStepShell } from "./CeremonyStepShell";

export function WrittenReviewStep({
  book,
  stepIndex,
  totalSteps,
  onNext,
  onSkip,
  onBack,
}: {
  book: Book;
  stepIndex: number;
  totalSteps: number;
  onNext: (updated: Book) => void;
  onSkip: () => void;
  onBack: () => void;
}) {
  const [review, setReview] = useState(book.review ?? "");
  const [shared, setShared] = useState(book.review_shared ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleNext() {
    if (!review.trim()) {
      onSkip();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${book.book_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...book, review: review.trim(), review_shared: shared }),
      });
      const responseBody = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(responseBody.error || "Save failed.");
      onNext({ ...book, ...responseBody });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CeremonyStepShell
      title="Written review"
      stepIndex={stepIndex}
      totalSteps={totalSteps}
      onNext={handleNext}
      onSkip={onSkip}
      onBack={onBack}
      nextLabel={saving ? "Saving..." : "Next"}
      nextDisabled={saving}
    >
      <div className="flex h-full flex-col gap-3">
        <textarea
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder="What did you think?"
          className="min-h-[220px] flex-1 rounded-lg border border-gold bg-surface-1 p-4 text-ink-warm outline-none focus:ring-2 focus:ring-accent/40"
          autoFocus
        />
        <ShareReviewToggle checked={shared} onChange={setShared} disabled={!review.trim()} />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </CeremonyStepShell>
  );
}
