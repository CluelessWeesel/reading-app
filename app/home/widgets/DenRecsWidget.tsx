import Link from "next/link";
import { WidgetCard } from "./WidgetCard";
import { CoverThumb } from "../../shared/CoverThumb";
import type { ReceivedRec } from "@/lib/recommendations";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <path d="M3 10 L16 4 L12 17 L9.5 11.5 Z M9.5 11.5 L16 4" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

const SHOWN = 4;

// Recommendations waiting for you -- answered on the TBR page.
export function DenRecsWidget({ recs }: { recs: ReceivedRec[] }) {
  if (recs.length === 0) return null;

  return (
    <WidgetCard
      title={`${recs.length} new recommendation${recs.length === 1 ? "" : "s"}`}
      accent="coral"
      icon={ICON}
      headerRight={
        <Link href="/tbr" className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
          Answer on TBR
        </Link>
      }
    >
      <ul className="space-y-2">
        {recs.slice(0, SHOWN).map((r) => (
          <li key={r.id} className="flex items-center gap-2.5">
            <CoverThumb title={r.title} coverUrl={r.coverUrl} className="aspect-[2/3] w-7" />
            <p className="min-w-0 flex-1 truncate text-xs text-ink-warm-muted">
              <span className="font-semibold text-ink-warm">{r.from}</span> recommends <span className="italic text-ink-warm">{r.title}</span>
            </p>
          </li>
        ))}
      </ul>
      {recs.length > SHOWN && <p className="mt-2 text-[11px] text-ink-warm-faint">and {recs.length - SHOWN} more</p>}
    </WidgetCard>
  );
}

DenRecsWidget.size = "feature" as const;
