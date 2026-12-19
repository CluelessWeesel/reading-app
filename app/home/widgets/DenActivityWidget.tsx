import Link from "next/link";
import { WidgetCard } from "./WidgetCard";
import { CoverThumb } from "../../shared/CoverThumb";
import { StarRating } from "../../library/StarRating";
import type { ActivityEvent } from "../../den/data";
import { KIND_ACCENT, KIND_LABEL, shortAgo } from "../../den/denFormat";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <path d="M4 5 L16 5 M4 10 L16 10 M4 15 L11 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

// The latest few starts / finishes / DNFs from other people (The Den's
// Activity tab, minus your own).
export function DenActivityWidget({ events, today }: { events: ActivityEvent[]; today: string }) {
  if (events.length === 0) return null;

  return (
    <WidgetCard title="Lately in the Den" accent="green" icon={ICON} headerRight={
      <Link href="/den" className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
        All activity
      </Link>
    }>
      <ul className="space-y-2">
        {events.map((e) => (
          <li key={`${e.kind}-${e.bookId}`} className="flex items-center gap-2.5">
            <CoverThumb title={e.title} coverUrl={e.coverUrl} className="aspect-[2/3] w-7" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-ink-warm-muted">
                <span className="font-semibold text-ink-warm">{e.person.displayName}</span>{" "}
                <span style={{ color: `var(--accent-${KIND_ACCENT[e.kind]})` }}>{KIND_LABEL[e.kind]}</span>{" "}
                <span className="italic text-ink-warm">{e.title}</span>
              </p>
              {e.kind === "finished" && e.score != null && (
                <span className="text-[11px]">
                  <StarRating score={e.score} />
                </span>
              )}
            </div>
            <span className="shrink-0 text-[11px] tabular-nums text-ink-warm-faint">{shortAgo(e.date, today)}</span>
          </li>
        ))}
      </ul>
    </WidgetCard>
  );
}

DenActivityWidget.size = "feature" as const;
