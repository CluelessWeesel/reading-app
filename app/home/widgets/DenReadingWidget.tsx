import Link from "next/link";
import { WidgetCard } from "./WidgetCard";
import { CoverThumb } from "../../shared/CoverThumb";
import type { ReadingNowBook } from "../../den/data";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <path d="M10 5 C8 4 5 4 3 5 L3 16 C5 15 8 15 10 16 C12 15 15 15 17 16 L17 5 C15 4 12 4 10 5 Z M10 5 L10 16" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

const SHOWN = 6;

// A strip of what other people are reading right now (The Den's Reading
// now tab, minus your own).
export function DenReadingWidget({ books }: { books: ReadingNowBook[] }) {
  if (books.length === 0) return null;

  return (
    <WidgetCard title="Reading now" accent="blue" icon={ICON} headerRight={
      <Link href="/den/reading" className="text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
        {books.length > SHOWN ? `All ${books.length}` : "See all"}
      </Link>
    }>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 md:grid-cols-3 lg:grid-cols-6">
        {books.slice(0, SHOWN).map((b) => (
          <div key={b.bookId} className="min-w-0" title={`${b.title} — ${Math.round(b.percent)}%`}>
            <CoverThumb title={b.title} coverUrl={b.coverUrl} className="aspect-[2/3] w-full" />
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-gold-ink/15">
              <div className="h-full rounded-full bg-accent" style={{ width: `${b.percent}%` }} />
            </div>
            <p className="mt-1 truncate text-[11px] font-medium text-ink-warm">{b.person.displayName}</p>
          </div>
        ))}
      </div>
    </WidgetCard>
  );
}

DenReadingWidget.size = "feature" as const;
