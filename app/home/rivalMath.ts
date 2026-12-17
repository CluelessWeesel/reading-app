import { daysBetweenInclusive } from "../shared/isoDate";
import { buildYearSeriesByDayOfYear } from "../stats/statsMath";
import type { DailyRow } from "../stats/types";

export type RivalData = {
  dayOfYear: number;
  currentPages: number;
  rivalPages: number;
  rivalYear: number;
  delta: number; // positive = ahead of the rival year, negative = behind
};

// "Rivalry" is against your best-ever completed year (highest page total),
// not always "last year" -- same day-of-year comparison either way. For the
// owner that's 2023; it's recomputed from each reader's own data, so it can
// change hands. Returns null with no completed year to compare against.
export function computeRival(dailyRows: DailyRow[], years: number[], currentYear: number, today: string): RivalData | null {
  const dayOfYear = daysBetweenInclusive(`${currentYear}-01-01`, today) - 1;

  const completedTotals = years
    .filter((y) => y < currentYear)
    .map((y) => ({ year: y, total: buildYearSeriesByDayOfYear(dailyRows, y).at(-1)?.y ?? 0 }))
    .filter((t) => t.total > 0);
  if (completedTotals.length === 0) return null;
  const RIVAL_YEAR = completedTotals.reduce((best, t) => (t.total > best.total ? t : best)).year;

  const currentSeries = buildYearSeriesByDayOfYear(dailyRows, currentYear);
  const rivalSeries = buildYearSeriesByDayOfYear(dailyRows, RIVAL_YEAR);

  const currentPages = currentSeries[dayOfYear]?.y ?? 0;
  const rivalPages = rivalSeries[Math.min(dayOfYear, rivalSeries.length - 1)]?.y ?? 0;
  if (currentPages === 0 && rivalPages === 0) return null;

  return { dayOfYear, currentPages, rivalPages, rivalYear: RIVAL_YEAR, delta: currentPages - rivalPages };
}
