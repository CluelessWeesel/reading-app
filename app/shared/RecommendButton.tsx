"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fraunces } from "./fonts";
import { fieldClass, modalLabelClass } from "./formControls";
import type { Recipient } from "@/lib/recommendations";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <path d="M3 10 L16 4 L12 17 L9.5 11.5 Z M9.5 11.5 L16 4" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

function whyNot(r: Recipient): string | null {
  if (r.alreadySent) return "Already recommended";
  if (r.alreadyRead) return "Already read it";
  if (r.onTheirTbr) return "Already on their TBR";
  return null;
}

function RecommendModal({ bookId, title, hasScore, onClose }: { bookId: number; title: string; hasScore: boolean; onClose: () => void }) {
  const [recipients, setRecipients] = useState<Recipient[] | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [includeScore, setIncludeScore] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/recommendations/recipients?book_id=${bookId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: Recipient[]) => live && setRecipients(data))
      .catch(() => live && setError("Couldn't load the people list."));
    return () => {
      live = false;
    };
  }, [bookId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function send() {
    if (!to) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book_id: bookId, to_handle: to, note, include_score: includeScore }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error || "Couldn't send that.");
    setSentTo(recipients?.find((r) => r.handle === to)?.displayName ?? "them");
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-gold bg-surface-3 p-6 shadow-lg">
        <h2 className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>Recommend</h2>
        <p className="mb-4 truncate text-sm italic text-ink-warm-muted">{title}</p>

        {sentTo ? (
          <>
            <p className="rounded-lg border border-gold bg-surface-1 p-4 text-sm text-ink-warm">
              Sent to {sentTo}. It&apos;ll wait in their TBR for them to add or pass on -- you&apos;ll see it in the activity feed if they read it.
            </p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={onClose} className="rounded-full bg-accent px-4 py-1.5 text-sm text-on-accent">
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={modalLabelClass()}>To</p>
            {recipients == null && !error && <p className="py-3 text-sm text-ink-warm-faint">Loading…</p>}
            {recipients?.length === 0 && <p className="py-3 text-sm text-ink-warm-faint">Nobody&apos;s on the People list yet.</p>}
            <div className="mb-4 space-y-1">
              {recipients?.map((r) => {
                const blocked = whyNot(r);
                return (
                  <label
                    key={r.handle}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                      to === r.handle ? "border-accent bg-surface-1" : "border-gold"
                    } ${blocked ? "opacity-50" : "cursor-pointer hover:bg-surface-1"}`}
                  >
                    <input type="radio" name="recommend-to" disabled={Boolean(blocked)} checked={to === r.handle} onChange={() => setTo(r.handle)} />
                    <span className="flex-1 text-ink-warm">{r.displayName}</span>
                    {blocked && <span className="text-xs text-ink-warm-faint">{blocked}</span>}
                  </label>
                );
              })}
            </div>

            <label className={modalLabelClass()} htmlFor="recommend-note">
              Note (optional)
            </label>
            <textarea
              id="recommend-note"
              className={`${fieldClass()} min-h-20`}
              maxLength={500}
              placeholder="Why they'll love it"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {hasScore && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-ink-warm">
                <input type="checkbox" checked={includeScore} onChange={(e) => setIncludeScore(e.target.checked)} />
                Include my stars
              </label>
            )}

            {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-full px-4 py-1.5 text-sm text-ink-warm-muted hover:text-ink-warm">
                Cancel
              </button>
              <button type="button" disabled={!to || busy} onClick={send} className="rounded-full bg-accent px-4 py-1.5 text-sm text-on-accent disabled:opacity-50">
                {busy ? "Sending…" : "Send"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

// "Recommend to…" -- a labelled button (book page) or a small icon (library
// cards and rows).
export function RecommendButton({
  bookId,
  title,
  hasScore,
  variant = "button",
  className = "",
}: {
  bookId: number;
  title: string;
  hasScore: boolean;
  variant?: "button" | "icon";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
          title="Recommend to…"
          aria-label={`Recommend ${title} to someone`}
          className={`rounded-full p-1.5 text-ink-warm-faint transition hover:bg-hover hover:text-ink-warm ${className}`}
        >
          {ICON}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex items-center gap-1.5 rounded-full border border-gold px-3 py-1 text-xs text-ink-warm-muted hover:text-ink-warm ${className}`}
        >
          {ICON}
          Recommend
        </button>
      )}
      {open && <RecommendModal bookId={bookId} title={title} hasScore={hasScore} onClose={() => setOpen(false)} />}
    </>
  );
}
