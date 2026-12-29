"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fraunces } from "../shared/fonts";

export type UnlockedSeriesLink = { series: string; parent: string; set_by: string | null; set_on: string | null };

// Family-tree links anyone can still change -- new ones readers have added,
// or ones unlocked here -- so the admin can lock the ones that matter.
export function SeriesLinksReview({ links }: { links: UnlockedSeriesLink[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function lock(series: string) {
    setBusy(series);
    setError(null);
    const res = await fetch("/api/series-tree/lock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ series, locked: true }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return setError("Couldn't lock that.");
    router.refresh();
  }

  return (
    <section className="mb-8">
      <h2 className={`${fraunces.className} mb-1 text-xl font-semibold text-ink-warm`}>Series family tree</h2>
      <p className="mb-3 text-sm text-ink-warm-faint">
        Unlocked links -- anyone reading the series can change these. Lock the ones that should stay put.
      </p>
      {error && <p className="mb-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {links.length === 0 ? (
        <p className="rounded-xl border border-gold bg-surface-1 p-4 text-sm text-ink-warm-faint">Every link is locked.</p>
      ) : (
        <ul className="divide-y divide-gold rounded-xl border border-gold bg-surface-1">
          {links.map((l) => (
            <li key={l.series} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
              <span className="text-ink-warm">
                {l.series} <span className="text-ink-warm-faint">under</span> {l.parent}
              </span>
              <span className="flex items-center gap-3 text-xs text-ink-warm-faint">
                {l.set_by ? `${l.set_by}${l.set_on ? `, ${l.set_on}` : ""}` : ""}
                <button
                  type="button"
                  onClick={() => lock(l.series)}
                  disabled={busy === l.series}
                  className="rounded-full border border-gold px-3 py-0.5 text-xs text-ink-warm-muted hover:bg-hover disabled:opacity-40"
                >
                  🔒 Lock
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
