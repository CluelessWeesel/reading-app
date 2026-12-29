"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CoverThumb } from "../../shared/CoverThumb";
import { fraunces } from "../../shared/fonts";
import { fieldClass, modalLabelClass, selectClass } from "../../shared/formControls";
import type { FillInCopy, FillInGroup, FillInOptions } from "@/lib/adminFillIn";
import { SubgenreInput } from "../../shared/SubgenreInput";

const PAGE = 60;

type MissingKey = keyof FillInGroup["missing"];
const MISSING_LABELS: [MissingKey, string][] = [
  ["cover", "Cover"],
  ["genre", "Genre"],
  ["subgenre", "Subgenre"],
  ["seriesNumber", "Series #"],
  ["year", "Year"],
  ["dates", "Dates"],
  ["format", "Format"],
  ["narrator", "Narrator"],
  ["pages", "Pages"],
  ["words", "Words"],
];

const chipClass = (on: boolean) =>
  `rounded-full border px-3 py-1 text-xs transition ${
    on ? "border-accent bg-accent text-on-accent" : "border-gold bg-surface-1 text-ink-warm-muted hover:text-ink-warm"
  }`;

const looksLikeUrl = (s: string) => /^https?:\/\/\S+$/.test(s.trim());

type CopyForm = { dateStarted: string; dateFinished: string; formatType: string; formatRaw: string; narrator: string };

function CopyRow({ copy, form, onChange }: { copy: FillInCopy; form: CopyForm; onChange: (f: CopyForm) => void }) {
  const set = (k: keyof CopyForm, v: string) => onChange({ ...form, [k]: v });
  if (copy.kind === "tbr") {
    return (
      <p className="text-xs text-ink-warm-faint">
        <span className="font-semibold text-ink-warm">{copy.who}</span> · on their TBR
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-gold bg-surface-1 p-3">
      <p className="mb-2 text-xs">
        <span className="font-semibold text-ink-warm">{copy.who}</span>
        <span className="text-ink-warm-faint">
          {copy.reading ? " · reading now" : copy.dateFinished ? "" : " · finish date unknown"}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-ink-warm-faint">
          Started
          <input type="date" className={fieldClass()} value={form.dateStarted} max={form.dateFinished || undefined} onChange={(e) => set("dateStarted", e.target.value)} />
        </label>
        <label className="text-[11px] text-ink-warm-faint">
          Finished
          <input
            type="date"
            className={fieldClass()}
            disabled={copy.reading}
            value={form.dateFinished}
            min={form.dateStarted || undefined}
            onChange={(e) => set("dateFinished", e.target.value)}
          />
        </label>
        <label className="text-[11px] text-ink-warm-faint">
          Format
          <select className={selectClass()} value={form.formatType} onChange={(e) => set("formatType", e.target.value)}>
            <option value="">--</option>
            <option value="physical">Physical</option>
            <option value="ebook">Ebook</option>
            <option value="audio">Audio</option>
          </select>
        </label>
        <label className="text-[11px] text-ink-warm-faint">
          Detail
          <input className={fieldClass()} list="fill-in-raws" placeholder="Kindle, Audible…" value={form.formatRaw} onChange={(e) => set("formatRaw", e.target.value)} />
        </label>
        {form.formatType === "audio" && (
          <label className="col-span-2 text-[11px] text-ink-warm-faint">
            Narrator
            <input className={fieldClass()} list="fill-in-narrators" placeholder="Separate several with commas" value={form.narrator} onChange={(e) => set("narrator", e.target.value)} />
          </label>
        )}
      </div>
    </div>
  );
}

function FillInModal({
  book,
  options,
  hasNext,
  onSaved,
  onClose,
}: {
  book: FillInGroup;
  options: FillInOptions;
  hasNext: boolean;
  onSaved: (next: boolean) => void;
  onClose: () => void;
}) {
  const [cover, setCover] = useState("");
  const [genre, setGenre] = useState(book.genre ?? "");
  const [subgenre, setSubgenre] = useState(book.subgenre ?? "");
  const [pages, setPages] = useState(book.pageCount ? String(book.pageCount) : "");
  const [words, setWords] = useState("");
  const [estimate, setEstimate] = useState(false);
  const [series, setSeries] = useState(book.series ?? "");
  const [seriesNumber, setSeriesNumber] = useState(book.seriesNumber != null ? String(book.seriesNumber) : "");
  const [year, setYear] = useState(book.yearReleased != null ? String(book.yearReleased) : "");
  const [copies, setCopies] = useState<Record<number, CopyForm>>(() =>
    Object.fromEntries(
      book.copies
        .filter((c) => c.kind === "book")
        .map((c) => [
          c.id,
          { dateStarted: c.dateStarted ?? "", dateFinished: c.dateFinished ?? "", formatType: c.formatType ?? "", formatRaw: c.formatRaw ?? "", narrator: c.narrator ?? "" },
        ])
    )
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const coverValid = looksLikeUrl(cover);
  const preview = coverValid ? cover.trim() : book.coverUrl;

  async function save(next: boolean) {
    if (cover.trim() && !coverValid) return setError("The cover needs to be an http(s) image link.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/fill-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: book.title,
        author: book.author,
        cover_url: cover.trim() || null,
        // Unchanged book-wide fields aren't sent, so saving one reader's
        // dates never rewrites the genre on everyone's copy.
        genre: genre !== (book.genre ?? "") ? genre : null,
        subgenre: subgenre.trim() !== (book.subgenre ?? "") ? subgenre.trim() : null,
        series: series.trim() !== (book.series ?? "") ? series.trim() : null,
        series_number: seriesNumber !== (book.seriesNumber != null ? String(book.seriesNumber) : "") ? seriesNumber || null : null,
        // Fills only the copies without a year, so it's sent only when some are.
        year_released: book.missing.year ? year || null : null,
        page_count: book.pageCount ? null : pages || null,
        word_count: estimate ? null : words || null,
        estimate_words: estimate,
        copies: Object.entries(copies).map(([id, f]) => ({
          id: Number(id),
          date_started: f.dateStarted || null,
          date_finished: f.dateFinished || null,
          format_type: f.formatType || null,
          format_raw: f.formatRaw.trim() || null,
          narrator: f.formatType === "audio" ? f.narrator.trim() || null : null,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error || "Couldn't save that.");
    onSaved(next);
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-gold bg-surface-3 p-6 shadow-lg">
        <div className="flex gap-4">
          <CoverThumb title={book.title} coverUrl={preview} className="aspect-[2/3] w-24 shadow-md" />
          <div className="min-w-0 flex-1">
            <h2 className={`${fraunces.className} text-lg font-semibold leading-snug text-ink-warm`}>{book.title}</h2>
            <p className="text-sm text-ink-warm-muted">{book.author}</p>
            <input
              type="url"
              autoFocus={!book.coverUrl}
              placeholder={book.coverUrl ? "Paste a link to change the cover" : "Paste a cover image link"}
              className={`${fieldClass()} mt-3`}
              value={cover}
              onChange={(e) => setCover(e.target.value)}
            />
          </div>
        </div>

        <p className="mb-1 mt-5 text-[11px] uppercase tracking-wide text-ink-warm-faint">For everyone who has it</p>
        <div className="grid grid-cols-2 gap-2">
          <label className={modalLabelClass()}>
            Genre
            <select className={selectClass()} value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="">--</option>
              {options.genres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className={modalLabelClass()}>
            Subgenre
            <SubgenreInput value={subgenre} onChange={setSubgenre} genre={genre || null} uses={options.subgenres} />
          </label>
          <label className={modalLabelClass()}>
            Series
            <input className={fieldClass()} list="fill-in-series" value={series} onChange={(e) => setSeries(e.target.value)} />
          </label>
          <label className={modalLabelClass()}>
            Number in series
            <input type="number" min={0} step="any" className={fieldClass()} value={seriesNumber} onChange={(e) => setSeriesNumber(e.target.value)} />
          </label>
          {book.missing.year && (
            <label className={modalLabelClass()}>
              Year released
              <input type="number" step={1} className={fieldClass()} value={year} onChange={(e) => setYear(e.target.value)} />
            </label>
          )}
          {!book.pageCount && (
            <label className={modalLabelClass()}>
              Pages
              <input type="number" min={1} className={fieldClass()} value={pages} onChange={(e) => setPages(e.target.value)} />
            </label>
          )}
          {book.missing.words && (
            <div className={modalLabelClass()}>
              Words
              <input
                type="number"
                min={1}
                aria-label="Words"
                className={fieldClass()}
                disabled={estimate}
                placeholder={book.wordCount ? book.wordCount.toLocaleString() : ""}
                value={words}
                onChange={(e) => setWords(e.target.value)}
              />
              <label className="mt-1 flex items-center gap-1.5 text-[11px] normal-case text-ink-warm-faint">
                <input type="checkbox" checked={estimate} onChange={(e) => setEstimate(e.target.checked)} />
                Estimate from pages (300–330 a page)
              </label>
            </div>
          )}
        </div>

        <p className="mb-1 mt-5 text-[11px] uppercase tracking-wide text-ink-warm-faint">Each reader</p>
        <div className="space-y-2">
          {book.copies.map((c) => (
            <CopyRow
              key={`${c.kind}-${c.id}`}
              copy={c}
              form={copies[c.id]}
              onChange={(f) => setCopies((all) => ({ ...all, [c.id]: f }))}
            />
          ))}
        </div>

        {error && <p className="mt-3 text-sm text-accent-coral">{error}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-1.5 text-sm text-ink-warm-muted hover:text-ink-warm">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => save(false)}
            className="rounded-full border border-gold bg-surface-1 px-4 py-1.5 text-sm text-ink-warm-muted hover:text-ink-warm disabled:opacity-50"
          >
            Save
          </button>
          {hasNext && (
            <button type="button" disabled={busy} onClick={() => save(true)} className="rounded-full bg-accent px-4 py-1.5 text-sm text-on-accent disabled:opacity-50">
              {busy ? "Saving…" : "Save & next"}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

// Every book (any account) with something missing, as a grid filtered by
// what's missing. Click one to fill in its cover, genre, pages and words for
// everyone, and each reader's own dates and format, in one go.
export function FillInBooks({ groups, options, onSaved }: { groups: FillInGroup[]; options: FillInOptions; onSaved: () => void }) {
  const [what, setWhat] = useState<MissingKey>("cover");
  const [reader, setReader] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Books saved this visit whose gap is now filled -- dropped straight
  // away so "Save & next" never lands back on the same book.
  const [done, setDone] = useState<Set<string>>(new Set());

  const readers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of groups) if (g.missing[what]) for (const who of new Set(g.copies.map((c) => c.who))) counts.set(who, (counts.get(who) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [groups, what]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      groups.filter(
        (g) =>
          g.missing[what] &&
          !done.has(`${what}:${g.key}`) &&
          (reader == null || g.copies.some((c) => c.who === reader)) &&
          (!q || g.title.toLowerCase().includes(q) || g.author.toLowerCase().includes(q))
      ),
    [groups, what, done, reader, q]
  );

  const openIndex = openKey ? visible.findIndex((g) => g.key === openKey) : -1;
  const open = openIndex >= 0 ? visible[openIndex] : null;

  function saved(book: FillInGroup, next: boolean) {
    const nextKey = visible[openIndex + 1]?.key ?? null;
    setDone((d) => new Set(d).add(`${what}:${book.key}`));
    setOpenKey(next ? nextKey : null);
    onSaved();
  }

  return (
    <>
      <datalist id="fill-in-series">
        {options.series.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="fill-in-narrators">
        {options.narrators.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="fill-in-raws">
        {options.formatRaws.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-warm-faint">Missing</span>
        {MISSING_LABELS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={chipClass(what === k)}
            onClick={() => {
              setWhat(k);
              setShown(PAGE);
            }}
          >
            {label} · {groups.filter((g) => g.missing[k]).length}
          </button>
        ))}
      </div>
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
        <p className="py-6 text-center text-sm text-ink-warm-faint">Nothing missing here.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
          {visible.slice(0, shown).map((g) => (
            <li key={g.key}>
              <button type="button" onClick={() => setOpenKey(g.key)} className="group w-full text-left" title={`${g.title} -- ${g.author}`}>
                <CoverThumb
                  title={g.title}
                  coverUrl={g.coverUrl}
                  className="aspect-[2/3] w-full transition group-hover:-translate-y-0.5 group-hover:shadow-md group-hover:ring-2 group-hover:ring-accent"
                />
                <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-ink-warm">{g.title}</p>
                <p className="truncate text-[11px] text-ink-warm-faint">{g.author}</p>
                <p className="truncate text-[11px] text-ink-warm-faint">{[...new Set(g.copies.map((c) => c.who))].join(", ")}</p>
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
        <FillInModal
          key={open.key}
          book={open}
          options={options}
          hasNext={openIndex < visible.length - 1}
          onSaved={(next) => saved(open, next)}
          onClose={() => setOpenKey(null)}
        />
      )}
    </>
  );
}
