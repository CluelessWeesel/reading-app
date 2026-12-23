"use client";

import { useEffect, useRef, useState } from "react";
import { CoverThumb } from "./CoverThumb";
import { fieldClass } from "./formControls";
import type { CatalogBook } from "@/lib/catalog";

export type { CatalogBook };

// Search-as-you-type over every book on LibriDen (/api/books/catalog), for
// the add forms: picking one hands back the title and author spelled the way
// everyone else has them, plus the shared details to prefill.
export function CatalogSearch({
  onSelect,
  onManual,
  autoFocus,
  placeholder = "Search for a book by title or author…",
}: {
  onSelect: (book: CatalogBook) => void;
  // "Not here" -- the caller switches to typing it in, carrying the text.
  onManual: (typed: string) => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogBook[] | null>(null);
  const [active, setActive] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const id = ++latest.current;
    const timer = setTimeout(() => {
      fetch(`/api/books/catalog?q=${encodeURIComponent(q)}`)
        .then((res) => (res.ok ? res.json() : { books: [] }))
        .then((data: { books: CatalogBook[] }) => {
          // Only the newest query's answer counts.
          if (id !== latest.current) return;
          setResults(data.books);
          setActive(0);
        })
        .catch(() => id === latest.current && setResults([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const shown = query.trim().length >= 2 ? results : null;

  return (
    <div>
      <input
        type="search"
        className={fieldClass()}
        placeholder={placeholder}
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (!shown?.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, shown.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            onSelect(shown[active]);
          }
        }}
      />
      {shown && (
        <ul className="mt-1 max-h-72 overflow-y-auto rounded-lg border border-gold bg-surface-2">
          {shown.map((b, i) => (
            <li key={b.key}>
              <button
                type="button"
                onClick={() => onSelect(b)}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === active ? "bg-hover" : ""}`}
              >
                <CoverThumb title={b.title} coverUrl={b.coverUrl} className="aspect-[2/3] w-8 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink-warm">{b.title}</span>
                  <span className="block truncate text-xs text-ink-warm-faint">
                    {b.author}
                    {b.series && ` · ${b.series}${b.seriesNumber != null ? ` #${b.seriesNumber}` : ""}`}
                  </span>
                </span>
                {b.mine && (
                  <span className="shrink-0 rounded-full border border-gold px-2 py-0.5 text-[10px] text-ink-warm-faint">
                    {b.mine === "library" ? "On your shelf" : "On your TBR"}
                  </span>
                )}
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-2 text-xs text-ink-warm-faint">No book on LibriDen matches that yet.</li>}
        </ul>
      )}
      <button
        type="button"
        onClick={() => onManual(query.trim())}
        className="mt-2 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
      >
        Not here? Add it by hand
      </button>
    </div>
  );
}
