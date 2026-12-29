"use client";

import { OwnerLink } from "../shared/ReadOnlyContext";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { FORMAT_LABELS } from "../shared/formatLabels";
import { isFinished } from "../shared/isFinished";
import { fraunces } from "../shared/fonts";
import { LeaderboardCreator } from "./LeaderboardCreator";
import { AuthorName, RankedList, pillClass } from "./LeaderboardShared";
import {
  buildAuthorIdMap,
  computeBookPaceLeaderboard,
  computeFlatLeaderboards,
  computeSeriesLeaderboards,
  METRIC_LABELS,
  METRICS,
} from "./leaderboardMath";
import type { BookFormatFilter, LeaderboardEntry, MetricKey, SeriesLevelFilter } from "./leaderboardMath";
import { SectionShell } from "./SectionShell";
import type { BookSummary, Scope, SeriesParent } from "./types";

function BookTitle({ entry }: { entry: LeaderboardEntry }) {
  if (entry.bookId == null) return <span className="truncate text-ink-warm">{entry.name}</span>;
  return (
    <OwnerLink href={`/books/${entry.bookId}`} className="truncate text-ink-warm hover:underline">
      {entry.name}
    </OwnerLink>
  );
}

function MinBooksToggle({
  on,
  onToggle,
  label = "2+ books",
}: {
  on: boolean;
  onToggle: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      className={`rounded-full border px-3 py-1 text-xs transition ${
        on ? "border-accent bg-accent/10 text-ink-warm" : "border-gold text-ink-warm-faint hover:text-ink-warm"
      }`}
    >
      {label}
    </button>
  );
}

function LeaderboardCard({
  title,
  entriesByMetric,
  renderName,
  showMinBooksToggle,
  minBooksOn,
  onToggleMinBooks,
  dimensionToggle,
  extraToggle,
  onlyMetrics,
}: {
  title: string;
  entriesByMetric: Record<MetricKey, LeaderboardEntry[]>;
  renderName?: (entry: LeaderboardEntry) => ReactNode;
  showMinBooksToggle: boolean;
  minBooksOn: boolean;
  onToggleMinBooks: () => void;
  // An extra pill row above the metric selector -- e.g. Genre/Subgenre, or
  // Author/Series for the Consistency card, which doesn't have one fixed
  // grouping the way Authors/Series/Format do.
  dimensionToggle?: { options: { key: string; label: string }[]; value: string; onChange: (key: string) => void };
  // An on/off pill beside the dimension row, shown for every metric (the
  // Series card's Rereads).
  extraToggle?: { label: string; on: boolean; onToggle: () => void };
  // Restricts which metrics are selectable -- Consistency only ever shows
  // avgPercentile, so there's no pill row to pick a metric at all.
  onlyMetrics?: MetricKey[];
}) {
  const metricsToShow = onlyMetrics ?? METRICS;
  const [metric, setMetric] = useState<MetricKey>(metricsToShow[0]);
  const activeMetric = metricsToShow.includes(metric) ? metric : metricsToShow[0];

  return (
    <div className="rounded-xl border border-gold bg-surface-1 p-4">
      <h3 className={`${fraunces.className} mb-3 text-base font-semibold text-ink-warm`}>{title}</h3>

      {(dimensionToggle || extraToggle) && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {dimensionToggle?.options.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => dimensionToggle.onChange(o.key)}
              aria-pressed={dimensionToggle.value === o.key}
              className={pillClass(dimensionToggle.value === o.key)}
            >
              {o.label}
            </button>
          ))}
          {extraToggle && <MinBooksToggle on={extraToggle.on} onToggle={extraToggle.onToggle} label={extraToggle.label} />}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {metricsToShow.length > 1 &&
          metricsToShow.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              aria-pressed={activeMetric === m}
              className={pillClass(activeMetric === m)}
            >
              {METRIC_LABELS[m]}
            </button>
          ))}
        {showMinBooksToggle && (activeMetric === "avgScore" || activeMetric === "avgPercentile") && (
          <MinBooksToggle on={minBooksOn} onToggle={onToggleMinBooks} />
        )}
      </div>

      <RankedList entries={entriesByMetric[activeMetric]} renderName={renderName} />
    </div>
  );
}

function BookPaceCard({
  combined,
  physical,
  audio,
  indieOnly,
  onToggleIndie,
}: {
  combined: LeaderboardEntry[];
  physical: LeaderboardEntry[];
  audio: LeaderboardEntry[];
  indieOnly: boolean;
  onToggleIndie: () => void;
}) {
  const [mode, setMode] = useState<"combined" | "split">("combined");

  return (
    <div className="rounded-xl border border-gold bg-surface-1 p-4">
      <h3 className={`${fraunces.className} mb-3 text-base font-semibold text-ink-warm`}>Books, fastest to slowest</h3>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setMode("combined")} aria-pressed={mode === "combined"} className={pillClass(mode === "combined")}>
          Combined
        </button>
        <button type="button" onClick={() => setMode("split")} aria-pressed={mode === "split"} className={pillClass(mode === "split")}>
          Split by format
        </button>
        <MinBooksToggle on={indieOnly} onToggle={onToggleIndie} label="Indie only" />
      </div>

      {mode === "combined" ? (
        <RankedList entries={combined} renderName={(e) => <BookTitle entry={e} />} />
      ) : (
        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-[10px] font-medium uppercase tracking-wide text-ink-warm-faint">Physical</h4>
            <RankedList entries={physical} renderName={(e) => <BookTitle entry={e} />} />
          </div>
          <div>
            <h4 className="mb-2 text-[10px] font-medium uppercase tracking-wide text-ink-warm-faint">Audio</h4>
            <RankedList entries={audio} renderName={(e) => <BookTitle entry={e} />} />
          </div>
        </div>
      )}
    </div>
  );
}

function formatTypeGroupKey(b: BookSummary): string | null {
  return b.format_type ? (FORMAT_LABELS[b.format_type] ?? b.format_type) : null;
}
// The specific source/edition (Libby, Hardcover, Audible, ...) rather than
// the broad physical/audio/ebook bucket.
function formatDetailGroupKey(b: BookSummary): string | null {
  return b.format_raw;
}

export function LeaderboardsSection({
  books,
  seriesParents,
  scope,
}: {
  books: BookSummary[];
  seriesParents: SeriesParent[];
  scope: Scope;
}) {
  const [authorMinBooksOn, setAuthorMinBooksOn] = useState(true);
  const [seriesMinBooksOn, setSeriesMinBooksOn] = useState(true);
  const [bookPaceIndieOnly, setBookPaceIndieOnly] = useState(false);
  const [seriesLevelFilter, setSeriesLevelFilter] = useState<SeriesLevelFilter>("all");
  // Off: each book counts once (its latest read), so a reread series shows
  // its real length. On: every read counts.
  const [seriesRereadsOn, setSeriesRereadsOn] = useState(false);
  const [genreDimension, setGenreDimension] = useState<"genre" | "subgenre">("genre");
  const [genreMinBooksOn, setGenreMinBooksOn] = useState(true);
  const [formatDimension, setFormatDimension] = useState<"type" | "detail">("type");
  const [formatMinBooksOn, setFormatMinBooksOn] = useState(true);
  const [consistencyGroupBy, setConsistencyGroupBy] = useState<"author" | "series">("author");
  const [consistencyMinBooksOn, setConsistencyMinBooksOn] = useState(true);

  // A book only counts once actually finished -- a couple of books carry a
  // year_read (or none at all) with no date_finished, score, or status, and
  // aren't done yet.
  const scopedBooks = useMemo(
    () => books.filter((b) => isFinished(b) && (scope.kind === "all" || b.year_read === scope.year)),
    [books, scope]
  );
  const authorIdMap = useMemo(() => buildAuthorIdMap(books), [books]);

  const authorBoards = useMemo(
    () => computeFlatLeaderboards(scopedBooks, (b) => b.author, authorMinBooksOn ? 2 : 1),
    [scopedBooks, authorMinBooksOn]
  );
  const seriesBoards = useMemo(
    () => computeSeriesLeaderboards(scopedBooks, seriesParents, seriesMinBooksOn ? 2 : 1, seriesLevelFilter, seriesRereadsOn),
    [scopedBooks, seriesParents, seriesMinBooksOn, seriesLevelFilter, seriesRereadsOn]
  );
  const genreBoards = useMemo(
    () =>
      computeFlatLeaderboards(
        scopedBooks,
        (b) => (genreDimension === "genre" ? b.genre : b.subgenre),
        genreMinBooksOn ? 2 : 1
      ),
    [scopedBooks, genreDimension, genreMinBooksOn]
  );
  const formatBoards = useMemo(
    () =>
      computeFlatLeaderboards(
        scopedBooks,
        formatDimension === "type" ? formatTypeGroupKey : formatDetailGroupKey,
        formatMinBooksOn ? 2 : 1
      ),
    [scopedBooks, formatDimension, formatMinBooksOn]
  );
  const consistencyAuthorBoards = useMemo(
    () => computeFlatLeaderboards(scopedBooks, (b) => b.author, consistencyMinBooksOn ? 2 : 1),
    [scopedBooks, consistencyMinBooksOn]
  );
  const consistencySeriesBoards = useMemo(
    () => computeSeriesLeaderboards(scopedBooks, seriesParents, consistencyMinBooksOn ? 2 : 1, "all", true),
    [scopedBooks, seriesParents, consistencyMinBooksOn]
  );

  const bookPaceBoards = useMemo(() => {
    const src = bookPaceIndieOnly ? scopedBooks.filter((b) => b.indie === true) : scopedBooks;
    const byFormat: Record<BookFormatFilter, LeaderboardEntry[]> = {
      all: computeBookPaceLeaderboard(src, "all"),
      physical: computeBookPaceLeaderboard(src, "physical"),
      audio: computeBookPaceLeaderboard(src, "audio"),
    };
    return byFormat;
  }, [scopedBooks, bookPaceIndieOnly]);

  return (
    <SectionShell title="Leaderboards">
      <div className="grid gap-4 md:grid-cols-3">
        <LeaderboardCard
          title="Authors"
          entriesByMetric={authorBoards}
          renderName={(e) => <AuthorName name={e.name} authorId={authorIdMap.get(e.name)} />}
          showMinBooksToggle
          minBooksOn={authorMinBooksOn}
          onToggleMinBooks={() => setAuthorMinBooksOn((v) => !v)}
        />
        <LeaderboardCard
          title="Series"
          entriesByMetric={seriesBoards}
          showMinBooksToggle
          minBooksOn={seriesMinBooksOn}
          onToggleMinBooks={() => setSeriesMinBooksOn((v) => !v)}
          dimensionToggle={{
            options: [
              { key: "all", label: "All" },
              { key: "main", label: "Main" },
              { key: "sub", label: "Sub" },
            ],
            value: seriesLevelFilter,
            onChange: (key) => setSeriesLevelFilter(key as SeriesLevelFilter),
          }}
          extraToggle={{ label: "Rereads", on: seriesRereadsOn, onToggle: () => setSeriesRereadsOn((v) => !v) }}
        />
        <BookPaceCard
          combined={bookPaceBoards.all}
          physical={bookPaceBoards.physical}
          audio={bookPaceBoards.audio}
          indieOnly={bookPaceIndieOnly}
          onToggleIndie={() => setBookPaceIndieOnly((v) => !v)}
        />

        <LeaderboardCard
          title="Genre"
          entriesByMetric={genreBoards}
          showMinBooksToggle
          minBooksOn={genreMinBooksOn}
          onToggleMinBooks={() => setGenreMinBooksOn((v) => !v)}
          dimensionToggle={{
            options: [
              { key: "genre", label: "Genre" },
              { key: "subgenre", label: "Subgenre" },
            ],
            value: genreDimension,
            onChange: (key) => setGenreDimension(key as "genre" | "subgenre"),
          }}
        />
        <LeaderboardCard
          title="Format"
          entriesByMetric={formatBoards}
          showMinBooksToggle
          minBooksOn={formatMinBooksOn}
          onToggleMinBooks={() => setFormatMinBooksOn((v) => !v)}
          dimensionToggle={{
            options: [
              { key: "type", label: "Format" },
              { key: "detail", label: "Detail" },
            ],
            value: formatDimension,
            onChange: (key) => setFormatDimension(key as "type" | "detail"),
          }}
        />
        <LeaderboardCard
          title="Consistency"
          entriesByMetric={consistencyGroupBy === "author" ? consistencyAuthorBoards : consistencySeriesBoards}
          renderName={consistencyGroupBy === "author" ? (e) => <AuthorName name={e.name} authorId={authorIdMap.get(e.name)} /> : undefined}
          showMinBooksToggle
          minBooksOn={consistencyMinBooksOn}
          onToggleMinBooks={() => setConsistencyMinBooksOn((v) => !v)}
          onlyMetrics={["avgPercentile"]}
          dimensionToggle={{
            options: [
              { key: "author", label: "Author" },
              { key: "series", label: "Series" },
            ],
            value: consistencyGroupBy,
            onChange: (key) => setConsistencyGroupBy(key as "author" | "series"),
          }}
        />
      </div>

      <div className="mt-4">
        <LeaderboardCreator books={books} seriesParents={seriesParents} />
      </div>
    </SectionShell>
  );
}
