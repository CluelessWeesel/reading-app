import Link from "next/link";
import { fraunces } from "../shared/fonts";
import { getTrackingYears } from "@/lib/trackingYears";
import { getAwardsName } from "@/lib/names";
import { getCategories, getSealedYears, getWeeselRows } from "./data";
import { HallOfFame } from "./HallOfFame";
import { SeasonTracker } from "./SeasonTracker";
import { WeeselYearCard } from "./WeeselYearCard";
import {
  computeAuthorCrowns,
  computeBookCrowns,
  computeCrownsPerYear,
  computeDynasties,
  computeMostNominatedWithoutWin,
} from "./weeselMath";

// The awards overview for one reader -- their own (/weesels) or, with
// readOnly, a shared owner's (/u/<handle>/weesels): no leaderboard link,
// season tracker (a private shortlist) or ceremony entry for a viewer.
export async function WeeselsOverview({ userId, readOnly = false }: { userId: string; readOnly?: boolean }) {
  const [sealedYears, rows, categories] = await Promise.all([getSealedYears(userId), getWeeselRows(userId), getCategories()]);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));

  const winnerCountByYear = new Map<number, number>();
  for (const r of rows) {
    if (r.result !== "winner") continue;
    winnerCountByYear.set(r.year, (winnerCountByYear.get(r.year) ?? 0) + 1);
  }

  const bookCrowns = computeBookCrowns(rows);
  const authorCrowns = computeAuthorCrowns(rows, categoriesById);
  const { books: mostNominatedBooks, authors: mostNominatedAuthors } = computeMostNominatedWithoutWin(
    rows,
    categoriesById
  );
  const dynasties = computeDynasties(rows, categories);
  const crownsPerYear = computeCrownsPerYear(rows);
  const currentYear = new Date().getFullYear();
  const { years: YEARS } = await getTrackingYears(userId, currentYear);
  const awardsName = await getAwardsName(userId);
  const currentYearInSeason = YEARS.includes(currentYear) && !sealedYears.has(currentYear);

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>The {awardsName}</h1>
            <p className="mt-1 text-sm text-ink-warm-faint">The annual reading awards, archived.</p>
          </div>
          {!readOnly && <Link
            href="/weesels/leaderboard"
            className="rounded-full border border-gold bg-surface-1 px-4 py-2 text-sm font-medium text-ink-warm-muted transition hover:bg-hover hover:text-ink-warm"
          >
            Author wins leaderboard &rarr;
          </Link>}
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {YEARS.map((year) => (
            <WeeselYearCard
              key={year}
              year={year}
              sealed={sealedYears.has(year)}
              winnerCount={winnerCountByYear.get(year) ?? 0}
              readOnly={readOnly}
            />
          ))}
        </div>

        {currentYearInSeason && !readOnly && <SeasonTracker userId={userId} year={currentYear} />}

        <HallOfFame
          bookCrowns={bookCrowns}
          authorCrowns={authorCrowns}
          mostNominatedBooks={mostNominatedBooks}
          mostNominatedAuthors={mostNominatedAuthors}
          dynasties={dynasties}
          crownsPerYear={crownsPerYear}
        />
      </div>
    </div>
  );
}
