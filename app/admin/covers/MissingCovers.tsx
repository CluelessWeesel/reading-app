"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CoverThumb } from "../../shared/CoverThumb";
import { fraunces } from "../../shared/fonts";
import { fieldClass } from "../../shared/formControls";
import type { MissingCoverGroup } from "@/lib/masterCovers";

const PAGE = 60;

const chipClass = (on: boolean) =>
  `rounded-full border px-3 py-1 text-xs transition ${
    on ? "border-accent bg-accent text-on-accent" : "border-gold bg-surface-1 text-ink-warm-muted hover:text-ink-warm"
  }`;

function looksLikeUrl(s: string) {
  return /^https?:\/\/\S+$/.test(s.trim());
}

// The pop-up for one book: paste a link, see it, save. "Save & next" opens
// the next book in the grid straight away, for working down the list.
function CoverModal({
  book,
  busy,
  hasNext,
  onSave,
  onClose,
}: {
  book: MissingCoverGroup;
  busy: boolean;
  hasNext: boolean;
  onSave: (url: string, next: boolean) => void;
  onClose: () => void;
}) {
  const [url, setUrl] = useState("");
  const valid = looksLikeUrl(url);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-gold bg-surface-3 p-6 shadow-lg">
        <div className="flex gap-4">
          <CoverThumb title={book.title} coverUrl={valid ? url.trim() : null} className="aspect-[2/3] w-28 shadow-md" />
          <div className="min-w-0 flex-1">
            <h2 className={`${fraunces.className} text-lg font-semibold leading-snug text-ink-warm`}>{book.title}</h2>
            <p className="text-sm text-ink-warm-muted">{book.author}</p>
            <p className="mt-2 text-xs text-ink-warm-faint">
              Missing for {book.readers.join(", ")}
              {book.copies > book.readers.length && ` (${book.copies} copies)`}
            </p>
          </div>
        </div>

        <form
          className="mt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !busy) onSave(url.trim(), hasNext);
          }}
        >
          <input
            type="url"
            autoFocus
            placeholder="Paste a cover image link"
            className={fieldClass()}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          {url.trim() && !valid && <p className="mt-1 text-xs text-accent-coral">That needs to be an http(s) image link.</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-full px-4 py-1.5 text-sm text-ink-warm-muted hover:text-ink-warm">
              Cancel
            </button>
            <button
              type="button"
              disabled={!valid || busy}
              onClick={() => onSave(url.trim(), false)}
              className="rounded-full border border-gold bg-surface-1 px-4 py-1.5 text-sm text-ink-warm-muted hover:text-ink-warm disabled:opacity-50"
            >
              Save
            </button>
            {hasNext && (
              <button type="submit" disabled={!valid || busy} className="rounded-full bg-accent px-4 py-1.5 text-sm text-on-accent disabled:opacity-50">
                {busy ? "Saving…" : "Save & next"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

// Every book on any account with no cover, as a grid. Click one to give it
// a cover: it becomes that book's master and fills every empty copy.
export function MissingCovers({
  missing,
  busy,
  onSet,
}: {
  missing: MissingCoverGroup[];
  busy: boolean;
  onSet: (title: string, author: string, url: string) => Promise<unknown>;
}) {
  const [reader, setReader] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Books saved this visit -- hidden straight away, before the refreshed
  // list arrives, so "Save & next" never lands back on the same book.
  const [done, setDone] = useState<Set<string>>(new Set());

  const readers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of missing) for (const r of g.readers) counts.set(r, (counts.get(r) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [missing]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      missing.filter(
        (g) =>
          !done.has(g.key) &&
          (reader == null || g.readers.includes(reader)) &&
          (!q || g.title.toLowerCase().includes(q) || g.author.toLowerCase().includes(q))
      ),
    [missing, done, reader, q]
  );

  const openIndex = openKey ? visible.findIndex((g) => g.key === openKey) : -1;
  const open = openIndex >= 0 ? visible[openIndex] : null;

  async function save(book: MissingCoverGroup, url: string, next: boolean) {
    const nextKey = visible[openIndex + 1]?.key ?? null;
    if (!(await onSet(book.title, book.author, url))) return;
    setDone((d) => new Set(d).add(book.key));
    setOpenKey(next ? nextKey : null);
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" className={chipClass(reader == null)} onClick={() => setReader(null)}>
          Everyone
        </button>
        {readers.map(([name, n]) => (
          <button key={name} type="button" className={chipClass(reader === name)} onClick={() => setReader(reader === name ? null : name)}>
            {name} · {n}
          </button>
        ))}
        <input
          type="search"
          placeholder="Search title or author"
          className={`${fieldClass()} ml-auto max-w-xs`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
        />
      </div>

      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-warm-faint">{missing.length === 0 ? "Every book has a cover." : "Nothing matches."}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
          {visible.slice(0, shown).map((g) => (
            <li key={g.key}>
              <button type="button" onClick={() => setOpenKey(g.key)} className="group w-full text-left" title={`${g.title} -- ${g.author}`}>
                <CoverThumb
                  title={g.title}
                  coverUrl={null}
                  className="aspect-[2/3] w-full transition group-hover:-translate-y-0.5 group-hover:shadow-md group-hover:ring-2 group-hover:ring-accent"
                />
                <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-ink-warm">{g.title}</p>
                <p className="truncate text-[11px] text-ink-warm-faint">{g.author}</p>
                <p className="truncate text-[11px] text-ink-warm-faint">
                  {g.readers.join(", ")}
                  {g.copies > g.readers.length && ` · ${g.copies}`}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
      {visible.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className="mt-3 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
        >
          Show more ({visible.length - shown} left)
        </button>
      )}

      {open && (
        <CoverModal
          key={open.key}
          book={open}
          busy={busy}
          hasNext={openIndex < visible.length - 1}
          onSave={(url, next) => save(open, url, next)}
          onClose={() => setOpenKey(null)}
        />
      )}
    </>
  );
}
