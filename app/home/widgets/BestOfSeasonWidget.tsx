import Link from "next/link";
import { WidgetCard } from "./WidgetCard";
import type { SeasonPick } from "../seasonMath";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <path d="M6 3h8v4a4 4 0 0 1-8 0V3Z M10 11v3 M7 17h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// The highest-scored finishes of the last three months.
export function BestOfSeasonWidget({ picks }: { picks: SeasonPick[] | null }) {
  if (!picks) return null;
  const [top, ...rest] = picks;

  return (
    <WidgetCard title="Best of the season" accent="amber" icon={ICON} compact>
      <Link href={`/books/${top.bookId}`} className="block truncate text-sm font-medium text-ink-warm hover:underline">
        {top.title}
      </Link>
      <p className="mb-2 truncate text-xs text-ink-warm-faint">
        {top.score.toFixed(1)}
        {top.author ? ` · ${top.author}` : ""}
      </p>
      {rest.length > 0 && (
        <ul className="space-y-0.5">
          {rest.map((p) => (
            <li key={p.bookId} className="truncate text-xs text-ink-warm-faint">
              <Link href={`/books/${p.bookId}`} className="text-ink-warm hover:underline">
                {p.title}
              </Link>{" "}
              · {p.score.toFixed(1)}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-ink-warm-faint">Last 3 months</p>
    </WidgetCard>
  );
}

BestOfSeasonWidget.size = "compact" as const;
