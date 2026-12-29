import { WidgetCard } from "./WidgetCard";
import { BestOfSeasonList } from "./BestOfSeasonList";
import type { SeasonPick, SeasonWindow } from "../seasonMath";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <path d="M6 3h8v4a4 4 0 0 1-8 0V3Z M10 11v3 M7 17h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// A plain server component (so its size survives into page.tsx's grid);
// the window toggle lives in the BestOfSeasonList leaf.
export function BestOfSeasonWidget({ byWindow }: { byWindow: Record<SeasonWindow, SeasonPick[] | null> | null }) {
  if (!byWindow) return null;
  return (
    <WidgetCard title="Best of the season" accent="amber" icon={ICON} compact>
      <BestOfSeasonList byWindow={byWindow} />
    </WidgetCard>
  );
}

BestOfSeasonWidget.size = "compact" as const;
