"use client";

import { useEffect, useMemo, useState } from "react";
import { Cover } from "../shared/Cover";
import { CurrentlyReadingPanel } from "../shared/CurrentlyReadingPanel";
import { fraunces } from "../shared/fonts";
import { selectClass, labelClass } from "../shared/formControls";
import { formatCompactNumber } from "../shared/formatCompactNumber";
import { formatExactUtc, formatRelativeTime } from "../shared/relativeTime";
import { authorSortKey } from "../shared/authorSortKey";
import { StartBookModal } from "../shared/StartBookModal";
import { titleSortKey } from "../shared/titleSortKey";
import { MakeCallsFlow } from "./MakeCallsFlow";
import { PredictionModal } from "./PredictionModal";
import { TbrEntryModal } from "./TbrEntryModal";
import { TbrStatsPanel } from "./TbrStatsPanel";
import type { ResolvedPrediction } from "./tbrPredictionMath";
import type { TbrEntry } from "./types";
import type { ViewChoice } from "../shared/defaultViews";
import { useCloseOnScroll } from "../shared/useCloseOnScroll";
import { useReadOnly } from "../shared/ReadOnlyContext";

// Relative time ("3 minutes ago") depends on Date.now() at render time, which
// differs between the server-render pass and the client hydration pass --
// exactly the kind of thing that causes a hydration mismatch. Rendering
// nothing until after mount keeps the server/client hydration pass
// identical; the real text fills in a moment later as a normal client-side
// update, not a mismatch.
function LastAddedLabel({ iso }: { iso: string }) {
  const [mounted, setMounted] = useState(false);
  // The standard client-only-render idiom: this *is* the mismatch fix, not
  // an anti-pattern the lint rule usually warns against.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return (
    <p className="text-sm text-ink-warm-faint" title={formatExactUtc(iso)}>
      Last added {formatRelativeTime(iso)}
    </p>
  );
}

function BookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className={className} aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 6.04A8.97 8.97 0 0 0 6 3.75c-1.05 0-2.06.18-3 .51v14.25A8.99 8.99 0 0 1 6 18c2.3 0 4.41.87 6 2.29m0-14.25a8.97 8.97 0 0 1 6-2.29c1.05 0 2.06.18 3 .51v14.25A8.99 8.99 0 0 0 18 18a8.97 8.97 0 0 0-6 2.29m0-14.25v14.25"
      />
    </svg>
  );
}

function CartIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className={className} aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 3h1.39c.51 0 .95.34 1.09.84l.38 1.44M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.22c1.12-2.3 2.1-4.68 2.92-7.14a60 60 0 0 0-16.54-1.84M7.5 14.25 5.11 5.27M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
      />
    </svg>
  );
}

// "Date added" means something different per shelf now: when a book became
// owned, or when it became unowned, tracked independently (see
// supabase/migrations/0023_tbr_owned_dates.sql). Since a sorted view is
// always already filtered to one shelf, every entry being compared shares
// the same owned state -- so the right column falls out of the entry
// itself, no need to thread the active shelf into the comparator. Falls
// back to created_at for rows that predate this and haven't been backfilled.
function effectiveAddedDate(e: TbrEntry): string {
  if (e.owned === true) return e.owned_added_at ?? e.created_at;
  if (e.owned === false) return e.unowned_added_at ?? e.created_at;
  return e.created_at;
}

const SORTS = {
  title: {
    label: "Title (A–Z)",
    compare: (a: TbrEntry, b: TbrEntry) => titleSortKey(a.title).localeCompare(titleSortKey(b.title)),
  },
  author: {
    label: "Author (A–Z)",
    compare: (a: TbrEntry, b: TbrEntry) => {
      if (!a.author && !b.author) return 0;
      if (!a.author) return 1;
      if (!b.author) return -1;
      return authorSortKey(a.author).localeCompare(authorSortKey(b.author));
    },
  },
  word_count: {
    label: "Word count (highest)",
    compare: (a: TbrEntry, b: TbrEntry) => (b.word_count ?? -1) - (a.word_count ?? -1),
  },
  page_count: {
    label: "Page count (highest)",
    compare: (a: TbrEntry, b: TbrEntry) => (b.page_count ?? -1) - (a.page_count ?? -1),
  },
  date_added_newest: {
    label: "Date added (newest)",
    compare: (a: TbrEntry, b: TbrEntry) => effectiveAddedDate(b).localeCompare(effectiveAddedDate(a)),
  },
  date_added_oldest: {
    label: "Date added (oldest)",
    compare: (a: TbrEntry, b: TbrEntry) => effectiveAddedDate(a).localeCompare(effectiveAddedDate(b)),
  },
} as const;

type SortKey = keyof typeof SORTS;
type Shelf = "owned" | "unowned" | "unsorted";
type Layout = "list" | "card";

const ALL = "__all__";

// Short/medium/long by page count -- breakpoints chosen from the live TBR's
// own distribution (roughly a 3-way split: 139/206/172 entries), not an
// arbitrary "genre standard" page count.
type LengthBucket = "short" | "medium" | "long";

function lengthOf(pageCount: number | null): LengthBucket | null {
  if (pageCount == null) return null;
  if (pageCount < 300) return "short";
  if (pageCount < 500) return "medium";
  return "long";
}

const LENGTH_LABELS: Record<LengthBucket, string> = {
  short: "Short (<300 pg)",
  medium: "Medium (300–500 pg)",
  long: "Long (500+ pg)",
};

function formatLabel(raw: string): string {
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function libraryLabel(entry: TbrEntry): string | null {
  if (entry.library_uni && entry.library_other) return "Uni + library";
  if (entry.library_uni) return "Uni library";
  if (entry.library_other) return "Library";
  return null;
}

export function TbrView({
  entries: initialEntries,
  allGenres,
  allSubgenres,
  resolvedPredictions,
  tray,
  initialView,
}: {
  entries: TbrEntry[];
  allGenres: string[];
  allSubgenres: string[];
  resolvedPredictions: ResolvedPrediction[];
  // Your own TBR's "Recommended for you" tray, under the header.
  tray?: React.ReactNode;
  // The reader's default (Account page).
  initialView: ViewChoice;
}) {
  const readOnly = useReadOnly();
  const [entries, setEntries] = useState(initialEntries);
  const [search, setSearch] = useState("");
  const [shelf, setShelf] = useState<Shelf>("owned");
  const [layout, setLayout] = useState<Layout>(initialView);
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [genreFilter, setGenreFilter] = useState(ALL);
  const [subgenreFilter, setSubgenreFilter] = useState(ALL);
  const [formatFilter, setFormatFilter] = useState(ALL);
  const [lengthFilter, setLengthFilter] = useState(ALL);
  // Toggle buttons, not a dropdown -- both off means "no library filter",
  // either or both on means "show entries borrowable from at least one of
  // the toggled-on kinds" (an OR, not an AND: turning both on is meant to
  // widen what you see, not narrow it to library-everywhere books).
  const [libraryUniFilter, setLibraryUniFilter] = useState(false);
  const [libraryOtherFilter, setLibraryOtherFilter] = useState(false);
  const [modalTarget, setModalTarget] = useState<TbrEntry | "new" | null>(null);
  const [startBookTarget, setStartBookTarget] = useState<TbrEntry | "generic" | null>(null);
  // Off by default -- sealing only works if looking is a deliberate choice.
  const [showPredictions, setShowPredictions] = useState(false);
  const [predictTarget, setPredictTarget] = useState<TbrEntry | null>(null);
  const [makeCallsOpen, setMakeCallsOpen] = useState(false);

  const unpredictedCount = useMemo(() => entries.filter((e) => e.predicted_score == null).length, [entries]);

  function handlePredicted(updated: TbrEntry) {
    setEntries((prev) => prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e)));
    setPredictTarget(null);
  }

  const ownedCount = useMemo(() => entries.filter((e) => e.owned === true).length, [entries]);
  const unownedCount = useMemo(() => entries.filter((e) => e.owned === false).length, [entries]);
  const unsortedCount = useMemo(() => entries.filter((e) => e.owned == null).length, [entries]);

  const totalWords = useMemo(
    () => entries.reduce((sum, e) => sum + (e.word_count ?? 0), 0),
    [entries]
  );
  const totalWordsOwned = useMemo(
    () => entries.filter((e) => e.owned === true).reduce((sum, e) => sum + (e.word_count ?? 0), 0),
    [entries]
  );
  const totalWordsUnowned = useMemo(
    () => entries.filter((e) => e.owned === false).reduce((sum, e) => sum + (e.word_count ?? 0), 0),
    [entries]
  );
  const totalWordsUnsorted = useMemo(
    () => entries.filter((e) => e.owned == null).reduce((sum, e) => sum + (e.word_count ?? 0), 0),
    [entries]
  );

  const ownedFormatOptions = useMemo(
    () =>
      Array.from(
        new Set(entries.filter((e) => e.owned_or_format).map((e) => e.owned_or_format as string))
      ).sort(),
    [entries]
  );

  const genreOptions = useMemo(
    () => Array.from(new Set(entries.filter((e) => e.genre).map((e) => e.genre as string))).sort(),
    [entries]
  );

  // Cascades on the selected genre -- picking a genre narrows subgenre
  // options to only those that actually appear within it, instead of
  // showing every subgenre across the whole TBR regardless of relevance.
  const subgenreOptions = useMemo(
    () =>
      Array.from(
        new Set(
          entries
            .filter((e) => e.subgenre && (genreFilter === ALL || e.genre === genreFilter))
            .map((e) => e.subgenre as string)
        )
      ).sort(),
    [entries, genreFilter]
  );

  function handleGenreFilterChange(value: string) {
    setGenreFilter(value);
    setSubgenreFilter(ALL);
  }

  // created_at is only ever set on insert (never touched by an edit), so the
  // most recent one across all entries is exactly "when did I last add a
  // new book" -- not "when did I last edit one".
  const lastAdded = useMemo(
    () =>
      entries.length === 0
        ? null
        : entries.reduce((latest, e) => (e.created_at > latest ? e.created_at : latest), entries[0].created_at),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter(
        (e) =>
          !q ||
          e.title.toLowerCase().includes(q) ||
          (e.author && e.author.toLowerCase().includes(q))
      )
      .filter((e) => {
        if (shelf === "owned") return e.owned === true;
        if (shelf === "unowned") return e.owned === false;
        return e.owned == null;
      })
      .filter((e) => genreFilter === ALL || e.genre === genreFilter)
      .filter((e) => subgenreFilter === ALL || e.subgenre === subgenreFilter)
      .filter((e) => formatFilter === ALL || e.owned_or_format === formatFilter)
      .filter((e) => lengthFilter === ALL || lengthOf(e.page_count) === lengthFilter)
      .filter((e) => {
        if (!libraryUniFilter && !libraryOtherFilter) return true;
        return (libraryUniFilter && e.library_uni) || (libraryOtherFilter && e.library_other);
      })
      .sort(SORTS[sortKey].compare);
  }, [
    entries,
    search,
    shelf,
    sortKey,
    genreFilter,
    subgenreFilter,
    formatFilter,
    lengthFilter,
    libraryUniFilter,
    libraryOtherFilter,
  ]);

  const filtersActive =
    search.trim() !== "" ||
    genreFilter !== ALL ||
    subgenreFilter !== ALL ||
    formatFilter !== ALL ||
    lengthFilter !== ALL ||
    libraryUniFilter ||
    libraryOtherFilter;

  const activeFilterCount = [
    genreFilter !== ALL,
    subgenreFilter !== ALL,
    formatFilter !== ALL,
    lengthFilter !== ALL,
    libraryUniFilter,
    libraryOtherFilter,
  ].filter(Boolean).length;
  // Phone only: everything but search sits behind a Filters toggle so the pinned bar stays one line.
  const [filtersOpen, setFiltersOpen] = useState(false);
  useCloseOnScroll(filtersOpen, setFiltersOpen);

  function clearFilters() {
    setSearch("");
    setGenreFilter(ALL);
    setSubgenreFilter(ALL);
    setFormatFilter(ALL);
    setLengthFilter(ALL);
    setLibraryUniFilter(false);
    setLibraryOtherFilter(false);
  }

  function handleSaved(entry: TbrEntry) {
    setEntries((prev) => {
      const exists = prev.some((e) => e.id === entry.id);
      return exists ? prev.map((e) => (e.id === entry.id ? entry : e)) : [...prev, entry];
    });
    setModalTarget(null);
  }

  function handleDeleted(id: number) {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setModalTarget(null);
  }

  function handleCoverChange(id: number, coverUrl: string | null) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, cover_url: coverUrl } : e)));
  }

  function handleTbrConsumed(id: number) {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>
              To Be Read
            </h1>
            <p className="mt-1 text-sm text-ink-warm-faint">
              {entries.length} book{entries.length === 1 ? "" : "s"} ·{" "}
              {formatCompactNumber(totalWords)} words
            </p>
            <p className="text-xs text-ink-warm-faint">
              {formatCompactNumber(totalWordsOwned)} owned · {formatCompactNumber(totalWordsUnowned)} unowned
              {unsortedCount > 0 && ` · ${formatCompactNumber(totalWordsUnsorted)} unsorted`}
            </p>
            {lastAdded && <LastAddedLabel iso={lastAdded} />}
          </div>

          <div className="flex items-center gap-3">
            {!readOnly && <>
            <button
              type="button"
              onClick={() => setStartBookTarget("generic")}
              className="rounded-full bg-accent px-4 py-1.5 text-sm text-on-accent shadow-sm transition hover:brightness-95"
            >
              Start a book
            </button>
            <button
              type="button"
              onClick={() => setModalTarget("new")}
              className="rounded-full border border-gold bg-surface-1 px-4 py-1.5 text-sm text-ink-warm shadow-sm transition hover:bg-hover"
            >
              + Add entry
            </button>
            </>}

            <div className="flex gap-1 rounded-full border border-gold bg-surface-1 p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setLayout("list")}
                aria-pressed={layout === "list"}
                className={`rounded-full px-3 py-1 text-sm transition ${
                  layout === "list" ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
                }`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setLayout("card")}
                aria-pressed={layout === "card"}
                className={`rounded-full px-3 py-1 text-sm transition ${
                  layout === "card" ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
                }`}
              >
                Cards
              </button>
            </div>
          </div>
        </header>

        {tray}

        {!readOnly && <TbrStatsPanel
          unpredictedCount={unpredictedCount}
          resolvedPredictions={resolvedPredictions}
          showPredictions={showPredictions}
          onToggleShowPredictions={() => setShowPredictions((v) => !v)}
          onMakeCalls={() => setMakeCallsOpen(true)}
        />}

        {/* Always the signed-in reader's own books, so never on someone else's shared page. */}
        {!readOnly && <CurrentlyReadingPanel />}

        <div className="mb-2 flex gap-3">
          <button
            type="button"
            onClick={() => setShelf("owned")}
            aria-pressed={shelf === "owned"}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
              shelf === "owned"
                ? "border-accent bg-accent text-on-accent shadow-sm"
                : "border-gold bg-surface-1 text-ink-warm-muted hover:bg-hover"
            }`}
          >
            <BookIcon className="h-5 w-5" />
            Owned · {ownedCount}
          </button>
          <button
            type="button"
            onClick={() => setShelf("unowned")}
            aria-pressed={shelf === "unowned"}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
              shelf === "unowned"
                ? "border-accent bg-accent text-on-accent shadow-sm"
                : "border-gold bg-surface-1 text-ink-warm-muted hover:bg-hover"
            }`}
          >
            <CartIcon className="h-5 w-5" />
            Unowned · {unownedCount}
          </button>
        </div>

        {unsortedCount > 0 && (
          <button
            type="button"
            onClick={() => setShelf("unsorted")}
            className={`mb-6 block text-xs underline decoration-dotted underline-offset-4 ${
              shelf === "unsorted" ? "text-ink-warm" : "text-ink-warm-faint hover:text-ink-warm"
            }`}
          >
            {unsortedCount} unsorted
          </button>
        )}

        <div className="surface-flat sticky top-0 z-10 -mx-4 mb-8 rounded-none px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:py-4">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
              <label className={`${labelClass()} max-sm:sr-only`} htmlFor="tbr-search">
                Search
              </label>
              <input
                id="tbr-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or author..."
                className={`${selectClass()} w-full sm:w-auto`}
              />
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm shadow-sm transition sm:hidden ${
                activeFilterCount > 0 ? "border-accent bg-accent/10 text-ink-warm" : "border-gold bg-surface-1 text-ink-warm"
              }`}
            >
              {filtersOpen ? "Done" : `☰ Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}`}
            </button>

            <div className={`${filtersOpen ? "flex" : "hidden"} max-h-[60vh] w-full flex-wrap items-end gap-4 overflow-y-auto sm:contents`}>
            <div className="flex flex-col gap-1">
              <label className={labelClass()} htmlFor="tbr-sort-by">
                Sort by
              </label>
              <select
                id="tbr-sort-by"
                className={selectClass()}
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
              >
                {Object.entries(SORTS).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass()} htmlFor="tbr-genre">
                Genre
              </label>
              <select
                id="tbr-genre"
                className={selectClass()}
                value={genreFilter}
                onChange={(e) => handleGenreFilterChange(e.target.value)}
              >
                <option value={ALL}>All genres</option>
                {genreOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass()} htmlFor="tbr-subgenre">
                Subgenre
              </label>
              <select
                id="tbr-subgenre"
                className={selectClass()}
                value={subgenreFilter}
                onChange={(e) => setSubgenreFilter(e.target.value)}
              >
                <option value={ALL}>All subgenres</option>
                {subgenreOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass()} htmlFor="tbr-format">
                Format
              </label>
              <select
                id="tbr-format"
                className={selectClass()}
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value)}
              >
                <option value={ALL}>All formats</option>
                {ownedFormatOptions.map((f) => (
                  <option key={f} value={f}>
                    {formatLabel(f)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass()} htmlFor="tbr-length">
                Length
              </label>
              <select
                id="tbr-length"
                className={selectClass()}
                value={lengthFilter}
                onChange={(e) => setLengthFilter(e.target.value)}
              >
                <option value={ALL}>Any length</option>
                {(Object.keys(LENGTH_LABELS) as LengthBucket[]).map((l) => (
                  <option key={l} value={l}>
                    {LENGTH_LABELS[l]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <span className={labelClass()}>Library</span>
              <div className="flex gap-1 rounded-full border border-gold bg-surface-1 p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setLibraryUniFilter((v) => !v)}
                  aria-pressed={libraryUniFilter}
                  className={`rounded-full px-3 py-1 text-sm transition ${
                    libraryUniFilter ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
                  }`}
                >
                  Uni
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryOtherFilter((v) => !v)}
                  aria-pressed={libraryOtherFilter}
                  className={`rounded-full px-3 py-1 text-sm transition ${
                    libraryOtherFilter ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
                  }`}
                >
                  Other
                </button>
              </div>
            </div>

            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto text-sm text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
              >
                Clear filters
              </button>
            )}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="py-16 text-center text-sm text-ink-warm-faint">
            No TBR entries match these filters.
          </p>
        ) : layout === "list" ? (
          <ul className="surface-flat divide-y divide-gold rounded-xl">
            {filtered.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
                <Cover
                  id={entry.id}
                  title={entry.title}
                  coverUrl={entry.cover_url}
                  onCoverChange={handleCoverChange}
                  apiPath={`/api/tbr/${entry.id}/cover`}
                  className="aspect-[2/3] w-11"
                  initialClassName="text-xs"
                />
                <div className="min-w-0 flex-1">
                  {/* One line everywhere, so every row is the same height. */}
                  <h2 className={`${fraunces.className} truncate text-base font-semibold text-ink-warm`}>
                    {entry.title}
                  </h2>
                  <p className="truncate text-xs text-ink-warm-muted">{entry.author ?? "Unknown author"}</p>
                  <p className="truncate text-xs text-ink-warm-faint">
                    {entry.genre ?? "No genre"}
                    {entry.subgenre ? ` · ${entry.subgenre}` : ""}
                    {entry.owned_or_format ? ` · ${entry.owned_or_format}` : ""}
                    {/* On a phone the Owned / library tags fold into this line. */}
                    <span className="sm:hidden">
                      {entry.owned != null ? ` · ${entry.owned ? "Owned" : "Unowned"}` : ""}
                      {libraryLabel(entry) ? ` · ${libraryLabel(entry)}` : ""}
                    </span>
                  </p>
                </div>
                {entry.owned != null && (
                  <span
                    className={`hidden shrink-0 rounded-full px-2 py-0.5 text-xs sm:inline ${
                      entry.owned ? "bg-accent/10 text-accent" : "text-ink-warm-faint"
                    }`}
                  >
                    {entry.owned ? "Owned" : "Unowned"}
                  </span>
                )}
                {libraryLabel(entry) && (
                  <span className="hidden shrink-0 rounded-full border border-gold-strong px-2 py-0.5 text-xs text-ink-warm-muted sm:inline">
                    {libraryLabel(entry)}
                  </span>
                )}
                <div className="hidden shrink-0 text-right text-xs text-ink-warm-faint sm:block">
                  {entry.word_count != null ? `${entry.word_count.toLocaleString()} words` : "--"}
                </div>
                {/* Stacked on a phone, in a row from sm up. */}
                <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                {readOnly ? null : entry.predicted_score == null ? (
                  <button
                    type="button"
                    onClick={() => setPredictTarget(entry)}
                    className="shrink-0 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
                  >
                    Predict
                  </button>
                ) : (
                  showPredictions && (
                    <button
                      type="button"
                      onClick={() => setPredictTarget(entry)}
                      className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                    >
                      {entry.predicted_score.toFixed(1)} ±{entry.predicted_margin?.toFixed(1)}
                    </button>
                  )
                )}
                {!readOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStartBookTarget(entry)}
                      className="shrink-0 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
                    >
                      Start
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalTarget(entry)}
                      className="shrink-0 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
                    >
                      Edit
                    </button>
                  </>
                )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filtered.map((entry) => (
              // A plain div, not a button -- Cover renders its own <button>
              // internally (the cover-edit pencil overlay), and a <button>
              // can't contain a nested <button> without a hydration error.
              <div
                key={entry.id}
                className="surface-card group flex flex-col gap-2 rounded-xl p-2"
              >
                <Cover
                  id={entry.id}
                  title={entry.title}
                  coverUrl={entry.cover_url}
                  onCoverChange={handleCoverChange}
                  apiPath={`/api/tbr/${entry.id}/cover`}
                  roundedClassName="rounded-xl"
                />
                {/* Fixed-height text block (not per-line min-height guesses)
                    so every card's bottom edge lands at the same offset
                    regardless of title/author length -- same fix as the
                    library card grid's title-wrap alignment issue. */}
                <div className="flex h-20 flex-col gap-0.5 px-0.5">
                  <h2 className={`${fraunces.className} line-clamp-2 text-sm font-semibold leading-snug text-ink-warm`}>
                    {entry.title}
                  </h2>
                  <p className="truncate text-xs text-ink-warm-muted">{entry.author ?? "Unknown author"}</p>
                  <p className="truncate text-xs text-ink-warm-faint">
                    {entry.word_count != null ? `${entry.word_count.toLocaleString()} words` : "--"}
                  </p>
                </div>

                <div className="flex items-center gap-2 px-0.5">
                  {!readOnly && <button
                    type="button"
                    onClick={() => setModalTarget(entry)}
                    className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
                  >
                    Edit
                  </button>}
                  {readOnly ? null : entry.predicted_score == null ? (
                    <button
                      type="button"
                      onClick={() => setPredictTarget(entry)}
                      className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
                    >
                      Predict
                    </button>
                  ) : (
                    showPredictions && (
                      <button
                        type="button"
                        onClick={() => setPredictTarget(entry)}
                        className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                      >
                        {entry.predicted_score.toFixed(1)} ±{entry.predicted_margin?.toFixed(1)}
                      </button>
                    )
                  )}
                  {libraryLabel(entry) && (
                    <span className="ml-auto shrink-0 truncate rounded-full border border-gold-strong px-2 py-0.5 text-[10px] text-ink-warm-muted">
                      {libraryLabel(entry)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalTarget && (
        <TbrEntryModal
          entry={modalTarget === "new" ? null : modalTarget}
          allGenres={allGenres}
          subgenreOptions={allSubgenres}
          ownedFormatOptions={ownedFormatOptions}
          onClose={() => setModalTarget(null)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      )}

      {startBookTarget && (
        <StartBookModal
          initialTbrEntry={startBookTarget === "generic" ? null : startBookTarget}
          onClose={() => setStartBookTarget(null)}
          onStarted={() => setStartBookTarget(null)}
          onTbrEntryConsumed={handleTbrConsumed}
        />
      )}

      {predictTarget && (
        <PredictionModal
          entry={predictTarget}
          revealed={showPredictions}
          onClose={() => setPredictTarget(null)}
          onSaved={handlePredicted}
        />
      )}

      {makeCallsOpen && (
        <MakeCallsFlow
          initialQueue={entries.filter((e) => e.predicted_score == null)}
          onPredicted={handlePredicted}
          onDone={() => setMakeCallsOpen(false)}
        />
      )}
    </div>
  );
}
