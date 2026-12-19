"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CoverThumb } from "../shared/CoverThumb";
import { fraunces } from "../shared/fonts";
import { StarRating } from "../library/StarRating";
import type { ReceivedRec } from "@/lib/recommendations";

// Books people have recommended to you, waiting for a yes or no. "Add to
// TBR" makes the entry (with the sender as its gateway); "Not for me" just
// clears it -- the sender is never told either way.
export function RecommendedTray({ recs }: { recs: ReceivedRec[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(id: number, action: "accept" | "dismiss") {
    setBusyId(id);
    setError(null);
    const res = await fetch(`/api/recommendations/${id}/${action}`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) return setError(data.error || "Something went wrong.");
    router.refresh();
  }

  return (
    <section className="surface-flat mb-8 rounded-xl p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>Recommended for you</h2>
        <Link href="/den/recommendations" className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
          All recommendations
        </Link>
      </div>
      {error && <p className="mb-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {recs.map((r) => (
          <li key={r.id} className="flex gap-3 rounded-lg border border-gold bg-surface-1 p-3">
            <CoverThumb title={r.title} coverUrl={r.coverUrl} className="aspect-[2/3] w-14 shadow-md" />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-[11px] text-ink-warm-faint">
                From <span className="font-semibold text-ink-warm">{r.from}</span>
              </p>
              <p className={`${fraunces.className} line-clamp-2 text-sm font-semibold leading-snug text-ink-warm`}>{r.title}</p>
              {r.author && <p className="truncate text-xs text-ink-warm-faint">{r.author}</p>}
              {r.score != null && (
                <span className="mt-0.5 text-xs">
                  <StarRating score={r.score} />
                </span>
              )}
              {r.note && <p className="mt-1 line-clamp-3 text-xs italic text-ink-warm-muted">&ldquo;{r.note}&rdquo;</p>}
              {(r.onMyTbr || r.alreadyRead) && (
                <p className="mt-1 text-[11px] text-ink-warm-faint">{r.alreadyRead ? "You've already read this." : "Already on your TBR."}</p>
              )}
              <div className="mt-auto flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={busyId != null}
                  onClick={() => respond(r.id, "accept")}
                  className="rounded-full bg-accent px-3 py-1 text-xs text-on-accent disabled:opacity-50"
                >
                  {r.alreadyRead || r.onMyTbr ? "Thanks!" : "Add to TBR"}
                </button>
                <button
                  type="button"
                  disabled={busyId != null}
                  onClick={() => respond(r.id, "dismiss")}
                  className="rounded-full px-3 py-1 text-xs text-ink-warm-faint hover:text-ink-warm disabled:opacity-50"
                >
                  Not for me
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
