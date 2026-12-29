"use client";

import { useMemo, useState } from "react";
import { fraunces } from "@/app/shared/fonts";
import { computeScoreHistogram } from "@/app/stats/distributionMath";
import type { StatsData } from "@/app/stats/getStatsData";
import type { DailyRow } from "@/app/stats/types";
import { AuthorsSection } from "@/app/stats/compare/AuthorsSection";
import { CompareSection } from "@/app/stats/compare/CompareSection";
import type { CompareScope, CompareScopeData } from "@/app/stats/compare/compareScopeMath";
import { raceSeriesFor, resolveCompareScope } from "@/app/stats/compare/compareScopeMath";
import { FormatSection } from "@/app/stats/compare/FormatSection";
import { GenreEraSection } from "@/app/stats/compare/GenreEraSection";
import { PaceCompareSection } from "@/app/stats/compare/PaceCompareSection";
import { RaceChart } from "@/app/stats/compare/RaceChart";
import { TasteSection } from "@/app/stats/compare/TasteSection";
import { VolumeSection } from "@/app/stats/compare/VolumeSection";
import type { TasteMatch } from "../../overlapMath";

// You (blue, left) against one other reader (coral, right), over the same
// scope for both -- the /stats/compare sections, fed two readers' data
// instead of two years of one reader's.

const ME = { text: "text-accent-blue", bg: "bg-accent-blue", varName: "--accent-blue" };
const THEM = { text: "text-accent-coral", bg: "bg-accent-coral", varName: "--accent-coral" };
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Side = { name: string; data: StatsData };

function resolveFor(scope: CompareScope, side: Side, label: string): CompareScopeData {
  const d = side.data;
  const resolved = resolveCompareScope(scope, {
    dailyRows: d.dailyRows,
    formatDailyRows: d.formatDailyRows,
    books: d.books,
    goals: d.goals,
    today: d.today,
    currentYear: d.currentYear,
    trackingStart: `${d.years[0]}-01-01`,
  });
  return { ...resolved, label };
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString();
}

// ---------- Hero ----------

function TasteRing({ match }: { match: TasteMatch | null }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = match?.percent ?? 0;
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-24 w-24">
        <svg viewBox="0 0 80 80" className="h-24 w-24 -rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="7" className="text-hairline" />
          {match && (
            <circle
              cx="40"
              cy="40"
              r={r}
              fill="none"
              stroke="var(--accent-violet)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * c} ${c}`}
            />
          )}
        </svg>
        <p className={`${fraunces.className} absolute inset-0 flex items-center justify-center text-2xl font-semibold text-ink-warm`}>
          {match ? `${pct}%` : "?"}
        </p>
      </div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-warm-faint">Taste match</p>
      <p className="mt-0.5 max-w-[11rem] text-center text-[11px] text-ink-warm-faint">
        {match ? `${match.avgGap.toFixed(1)}★ apart on ${match.rated} shared books` : "Needs 3 books you've both rated"}
      </p>
    </div>
  );
}

function Hero({ me, them, headline, match }: { me: string; them: string; headline: string; match: TasteMatch | null }) {
  return (
    <div className="surface-flat relative mb-6 overflow-hidden rounded-2xl p-5 sm:p-8">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.10]"
        style={{ background: `linear-gradient(100deg, var(${ME.varName}) 0%, transparent 45%, transparent 55%, var(${THEM.varName}) 100%)` }}
      />
      <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
        <div className="text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-warm-faint">In the blue corner</p>
          <p className={`${fraunces.className} truncate text-2xl font-semibold sm:text-4xl ${ME.text}`}>{me}</p>
        </div>
        <TasteRing match={match} />
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-warm-faint">In the coral corner</p>
          <p className={`${fraunces.className} truncate text-2xl font-semibold sm:text-4xl ${THEM.text}`}>{them}</p>
        </div>
      </div>
      <p className={`${fraunces.className} relative mt-5 text-center text-lg text-ink-warm sm:text-xl`}>{headline}</p>
    </div>
  );
}

// ---------- Tale of the tape ----------

// `blurb` is set on the style rows -- they have no winner, so each says
// what the difference means instead.
type TapeRow = { label: string; mine: number | null; theirs: number | null; show: (n: number) => string; blurb?: string };

function TapeBar({ row, scored }: { row: TapeRow; scored: boolean }) {
  const a = row.mine ?? 0;
  const b = row.theirs ?? 0;
  const share = a + b > 0 ? a / (a + b) : 0.5;
  const myWin = scored && a > b;
  const theirWin = scored && b > a;
  return (
    <div className="grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-2 sm:grid-cols-[6rem_1fr_6rem]">
      <span className={`truncate text-right text-sm tabular-nums ${myWin ? `font-semibold ${ME.text}` : "text-ink-warm-muted"}`}>
        {myWin && "● "}
        {row.mine != null ? row.show(row.mine) : "--"}
      </span>
      <div>
        <p className="mb-1 text-center text-[10px] font-medium uppercase tracking-wide text-ink-warm-faint">{row.label}</p>
        <div className="flex h-2 overflow-hidden rounded-full bg-hairline">
          <div className={`${ME.bg} ${scored && !myWin ? "opacity-35" : ""}`} style={{ width: `${share * 100}%` }} />
          <div className={`${THEM.bg} ${scored && !theirWin ? "opacity-35" : ""}`} style={{ width: `${(1 - share) * 100}%` }} />
        </div>
        {row.blurb && <p className="mt-1 text-center text-[10px] text-ink-warm-faint">{row.blurb}</p>}
      </div>
      <span className={`truncate text-sm tabular-nums ${theirWin ? `font-semibold ${THEM.text}` : "text-ink-warm-muted"}`}>
        {row.theirs != null ? row.show(row.theirs) : "--"}
        {theirWin && " ●"}
      </span>
    </div>
  );
}

function TaleOfTheTape({ scored, style, me, them }: { scored: TapeRow[]; style: TapeRow[]; me: string; them: string }) {
  const decided = scored.filter((r) => r.mine != null && r.theirs != null && r.mine !== r.theirs);
  const myLeads = decided.filter((r) => r.mine! > r.theirs!).length;
  const theirLeads = decided.length - myLeads;
  const level = scored.length - decided.length;

  return (
    <CompareSection title="Tale of the tape">
      <div className="mb-1 grid grid-cols-[1fr_auto_1fr] items-end gap-4">
        <div className="text-right">
          <span className={`${fraunces.className} text-5xl font-semibold tabular-nums ${ME.text}`}>{myLeads}</span>
        </div>
        <span className="pb-2 text-xs text-ink-warm-faint">of {scored.length}</span>
        <div>
          <span className={`${fraunces.className} text-5xl font-semibold tabular-nums ${THEM.text}`}>{theirLeads}</span>
        </div>
      </div>
      <p className="mb-5 text-center text-xs text-ink-warm-faint">
        Categories each of you is ahead in -- the ● marks the leader on each line.
        {level > 0 && ` ${level} level.`}
      </p>
      <div className="space-y-3">
        {scored.map((r) => (
          <TapeBar key={r.label} row={r} scored />
        ))}
      </div>
      <p className="mt-4 border-t border-gold pt-3 text-sm text-ink-warm">
        {myLeads === theirLeads
          ? `All square -- ahead in ${myLeads} categories each.`
          : `${myLeads > theirLeads ? me : them} is ahead in ${Math.max(myLeads, theirLeads)} of the ${scored.length} categories.`}
      </p>

      <div className="mt-6 border-t border-gold pt-4">
        <p className={`${fraunces.className} text-base font-semibold text-ink-warm`}>Different, not better</p>
        <p className="mb-4 text-xs text-ink-warm-faint">How you each read -- no winners here, just style.</p>
        <div className="space-y-3">
          {style.map((r) => (
            <TapeBar key={r.label} row={r} scored={false} />
          ))}
        </div>
      </div>
    </CompareSection>
  );
}

// ---------- Month by month ----------

function periodTotals(rows: DailyRow[], scope: CompareScope, years: number[]): { key: string; label: string; pages: number }[] {
  if (scope.kind === "year") {
    const totals = Array<number>(12).fill(0);
    for (const r of rows) if (r.date.startsWith(`${scope.year}-`)) totals[Number(r.date.slice(5, 7)) - 1] += r.pages;
    return totals.map((pages, i) => ({ key: String(i), label: MONTHS[i], pages }));
  }
  return years.map((y) => ({
    key: String(y),
    label: `'${String(y).slice(2)}`,
    pages: rows.filter((r) => r.date.startsWith(`${y}-`)).reduce((s, r) => s + r.pages, 0),
  }));
}

function PeriodBars({ mine, theirs, me, them, byYear }: { mine: ReturnType<typeof periodTotals>; theirs: ReturnType<typeof periodTotals>; me: string; them: string; byYear: boolean }) {
  const max = Math.max(1, ...mine.map((p) => p.pages), ...theirs.map((p) => p.pages));
  let myWins = 0;
  let theirWins = 0;
  mine.forEach((p, i) => {
    if (p.pages > theirs[i].pages) myWins++;
    else if (theirs[i].pages > p.pages) theirWins++;
  });
  const unit = byYear ? "year" : "month";
  // Which month/year is pointed at (or tapped) -- named, with both totals,
  // in the line above the bars.
  const [hovered, setHovered] = useState<number | null>(null);
  const active = hovered != null ? { mine: mine[hovered], theirs: theirs[hovered] } : null;

  return (
    <CompareSection
      title={byYear ? "Year by year" : "Month by month"}
      verdict={
        myWins + theirWins === 0
          ? null
          : myWins === theirWins
            ? `${myWins} ${unit}s each.`
            : `${myWins > theirWins ? me : them} out-read the other in ${Math.max(myWins, theirWins)} of ${myWins + theirWins} ${unit}s.`
      }
    >
      <p className="mb-2 h-4 text-xs text-ink-warm-faint">
        {active ? (
          <>
            <span className="font-medium text-ink-warm">{byYear ? active.mine.key : MONTH_NAMES[Number(active.mine.key)]}</span>
            {" · "}
            <span className={ME.text}>{me} {fmt(active.mine.pages)}</span>
            {" · "}
            <span className={THEM.text}>{them} {fmt(active.theirs.pages)}</span> pages
          </>
        ) : (
          `Point at a ${unit} to see both totals.`
        )}
      </p>
      <div className="flex h-40 items-end gap-1 sm:gap-2" onMouseLeave={() => setHovered(null)}>
        {mine.map((p, i) => (
          <div
            key={p.key}
            onMouseEnter={() => setHovered(i)}
            onClick={() => setHovered((h) => (h === i ? null : i))}
            className={`flex h-full flex-1 cursor-default flex-col items-center transition-opacity ${
              hovered != null && hovered !== i ? "opacity-40" : ""
            }`}
          >
            <div className="flex w-full flex-1 items-end justify-center gap-px sm:gap-0.5">
              <div className={`w-1/2 rounded-t ${ME.bg}`} style={{ height: `${(p.pages / max) * 100}%` }} />
              <div className={`w-1/2 rounded-t ${THEM.bg}`} style={{ height: `${(theirs[i].pages / max) * 100}%` }} />
            </div>
            <span className="mt-1 text-[10px] text-ink-warm-faint">{p.label}</span>
          </div>
        ))}
      </div>
    </CompareSection>
  );
}

// ---------- Page ----------

function headlineFor(me: string, them: string, myPages: number, theirPages: number, myBooks: number, theirBooks: number, scopeText: string): string {
  if (myPages === 0 && theirPages === 0) return `Nothing logged ${scopeText} yet -- the bell hasn't rung.`;
  if (myPages === theirPages) return `Neck and neck ${scopeText}: ${fmt(myPages)} pages each.`;
  const lead = myPages > theirPages ? me : them;
  const gap = Math.abs(myPages - theirPages);
  const leaderBooks = myPages > theirPages ? myBooks : theirBooks;
  const trailerBooks = myPages > theirPages ? theirBooks : myBooks;
  const twist = leaderBooks < trailerBooks ? ` -- though ${lead === me ? them : me} has finished more books.` : ".";
  return `${lead} leads ${scopeText} by ${fmt(gap)} pages${twist}`;
}

export function HeadToHead({ me, them, match }: { me: Side; them: Side; match: TasteMatch | null }) {
  const currentYear = me.data.currentYear;
  const years = useMemo(() => [...new Set([...me.data.years, ...them.data.years])].sort((a, b) => a - b), [me.data.years, them.data.years]);
  const [scope, setScope] = useState<CompareScope>({ kind: "year", year: currentYear });

  const left = useMemo(() => resolveFor(scope, me, me.name), [scope, me]);
  const right = useMemo(() => resolveFor(scope, them, them.name), [scope, them]);

  const leftSeries = useMemo(() => raceSeriesFor(left, me.data.dailyRows, me.data.today, currentYear), [left, me.data, currentYear]);
  const rightSeries = useMemo(() => raceSeriesFor(right, them.data.dailyRows, them.data.today, currentYear), [right, them.data, currentYear]);
  const domainMaxX = Math.max(...leftSeries.map((p) => p.x), ...rightSeries.map((p) => p.x), 1);
  const domainMaxY = Math.max(...leftSeries.map((p) => p.y), ...rightSeries.map((p) => p.y), 1) * 1.05;

  const l = left.scopeData!;
  const r = right.scopeData!;
  const myHist = computeScoreHistogram(left.books);
  const theirHist = computeScoreHistogram(right.books);
  const audioShare = (d: CompareScopeData) => (d.books.length ? (d.books.filter((b) => b.format_type === "audio").length / d.books.length) * 100 : null);
  const oldest = (d: CompareScopeData) => {
    const ys = d.books.map((b) => b.year_released).filter((y): y is number => y != null);
    return ys.length ? Math.min(...ys) : null;
  };
  const longest = (d: CompareScopeData) => (d.books.length ? Math.max(...d.books.map((b) => b.page_count ?? 0)) : null);
  const fives = (h: typeof myHist) => h.buckets.find((b) => b.key === "5")?.count ?? 0;

  const distinct = (d: CompareScopeData, f: (b: CompareScopeData["books"][number]) => string | null) =>
    new Set(d.books.map(f).filter((v): v is string => Boolean(v))).size;

  const scored: TapeRow[] = [
    { label: "Books finished", mine: l.booksFinished, theirs: r.booksFinished, show: fmt },
    { label: "Pages read", mine: l.totalPages, theirs: r.totalPages, show: fmt },
    { label: "Words read (est.)", mine: l.totalWordsEstimate, theirs: r.totalWordsEstimate, show: (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${(n / 1000).toFixed(0)}k`) },
    { label: "Pages a day", mine: l.pagesPerDay, theirs: r.pagesPerDay, show: (n) => n.toFixed(1) },
    { label: "Days spent reading", mine: l.readingDays, theirs: r.readingDays, show: fmt },
    { label: "Longest streak", mine: l.bestStreak, theirs: r.bestStreak, show: (n) => `${n}d` },
    { label: "Longest book", mine: longest(left), theirs: longest(right), show: (n) => `${fmt(n)}p` },
    { label: "Different authors", mine: distinct(left, (b) => b.author?.trim().toLowerCase() || null), theirs: distinct(right, (b) => b.author?.trim().toLowerCase() || null), show: fmt },
    { label: "Genres explored", mine: distinct(left, (b) => b.genre), theirs: distinct(right, (b) => b.genre), show: fmt },
  ];
  const style: TapeRow[] = [
    { label: "Average book", mine: l.avgBookLength, theirs: r.avgBookLength, show: (n) => `${fmt(n)}p`, blurb: "Doorstoppers vs quick reads" },
    { label: "Average score", mine: myHist.mean, theirs: theirHist.mean, show: (n) => `${n.toFixed(2)}★`, blurb: "Higher is a more generous grader" },
    { label: "Five-star reads", mine: fives(myHist), theirs: fives(theirHist), show: fmt, blurb: "How often a book gets top marks" },
    { label: "Audio share", mine: audioShare(left), theirs: audioShare(right), show: (n) => `${n.toFixed(0)}%`, blurb: "Of books finished" },
    { label: "Oldest book", mine: oldest(left), theirs: oldest(right), show: String, blurb: "Earliest publication year" },
  ];

  const scopeText = scope.kind === "year" ? (scope.year === currentYear ? "this year" : `in ${scope.year}`) : "all-time";
  const headline = headlineFor(me.name, them.name, l.totalPages, r.totalPages, l.booksFinished, r.booksFinished, scopeText);

  const scopes: { key: string; scope: CompareScope; label: string }[] = [
    ...[...years].reverse().map((y) => ({ key: String(y), scope: { kind: "year", year: y } as CompareScope, label: String(y) })),
    { key: "all", scope: { kind: "all" }, label: "All-time" },
  ];
  const activeKey = scope.kind === "all" ? "all" : String(scope.kind === "year" ? scope.year : "");

  return (
    <>
      <Hero me={me.name} them={them.name} headline={headline} match={match} />

      <div className="mb-6 flex flex-wrap items-center justify-center gap-1.5">
        {scopes.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setScope(s.scope)}
            className={`rounded-full border px-3 py-0.5 text-xs ${
              activeKey === s.key ? "border-accent bg-accent text-on-accent" : "border-gold bg-surface-2 text-ink-warm-muted hover:text-ink-warm"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <TaleOfTheTape scored={scored} style={style} me={me.name} them={them.name} />

      <CompareSection title="The race" verdict={scope.kind === "all" ? "All-time is drawn as each reader's average pace across a year." : null}>
        <RaceChart
          domainMaxX={domainMaxX}
          domainMaxY={domainMaxY}
          left={{ label: me.name, points: leftSeries, colorClass: ME.text, dotClass: ME.bg }}
          right={{ label: them.name, points: rightSeries, colorClass: THEM.text, dotClass: THEM.bg }}
          startLabel="Jan 1"
          endLabel="Dec 31"
        />
      </CompareSection>

      <PeriodBars
        mine={periodTotals(me.data.dailyRows, scope, years)}
        theirs={periodTotals(them.data.dailyRows, scope, years)}
        me={me.name}
        them={them.name}
        byYear={scope.kind === "all"}
      />

      <VolumeSection
        left={left}
        right={right}
        dailyRows={me.data.dailyRows}
        formatDailyRows={me.data.formatDailyRows}
        tbrEntries={me.data.tbrEntries}
        rightDailyRows={them.data.dailyRows}
        rightFormatDailyRows={them.data.formatDailyRows}
        rightTbrEntries={them.data.tbrEntries}
        rightReadOnly
      />
      <PaceCompareSection left={left} right={right} dailyRows={me.data.dailyRows} rightDailyRows={them.data.dailyRows} rightBookLinks={false} />
      <TasteSection left={left} right={right} />
      <GenreEraSection left={left} right={right} people />
      <FormatSection left={left} right={right} />
      <AuthorsSection left={left} right={right} people />
    </>
  );
}
