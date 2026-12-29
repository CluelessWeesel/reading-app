import { daysBetweenInclusive } from "../shared/isoDate";
import { buildYearSeriesByDayOfYear } from "../stats/statsMath";
import type { DailyRow } from "../stats/types";

export type RivalData = {
  dayOfYear: number;
  currentPages: number;
  rivalPages: number;
  rivalYear: number;
  delta: number; // positive = ahead of the rival year, negative = behind
  // Every completed year with reading in it, for the picker, and whether
  // the rival is the automatic best year rather than one the reader chose.
  options: number[];
  isAuto: boolean;
};

// app_settings key holding the reader's chosen rival year (unset or not a
// completed year = their best year).
export const RIVAL_YEAR_SETTING = "rival_year";

// "Rivalry" is against your best-ever completed year (highest page total)
// unless you've picked another -- same day-of-year comparison either way.
// Recomputed from each reader's own data, so the best year can change
// hands. Returns null with no completed year to compare against.
export function computeRival(
  dailyRows: DailyRow[],
  years: number[],
  currentYear: number,
  today: string,
  chosenYear: number | null = null
): RivalData | null {
  const dayOfYear = daysBetweenInclusive(`${currentYear}-01-01`, today) - 1;

  const completedTotals = years
    .filter((y) => y < currentYear)
    .map((y) => ({ year: y, total: buildYearSeriesByDayOfYear(dailyRows, y).at(-1)?.y ?? 0 }))
    .filter((t) => t.total > 0);
  if (completedTotals.length === 0) return null;
  const bestYear = completedTotals.reduce((best, t) => (t.total > best.total ? t : best)).year;
  const isAuto = chosenYear == null || !completedTotals.some((t) => t.year === chosenYear);
  const RIVAL_YEAR = isAuto ? bestYear : chosenYear!;

  const currentSeries = buildYearSeriesByDayOfYear(dailyRows, currentYear);
  const rivalSeries = buildYearSeriesByDayOfYear(dailyRows, RIVAL_YEAR);

  const currentPages = currentSeries[dayOfYear]?.y ?? 0;
  const rivalPages = rivalSeries[Math.min(dayOfYear, rivalSeries.length - 1)]?.y ?? 0;
  if (currentPages === 0 && rivalPages === 0) return null;

  return {
    dayOfYear,
    currentPages,
    rivalPages,
    rivalYear: RIVAL_YEAR,
    delta: currentPages - rivalPages,
    options: completedTotals.map((t) => t.year).sort((a, b) => b - a),
    isAuto,
  };
}
