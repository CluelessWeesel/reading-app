import Link from "next/link";
import { fraunces } from "../shared/fonts";
import { AuthorPhoto } from "../authors/AuthorPhoto";
import type { NarratorSummary } from "./types";

// Reuses AuthorPhoto directly -- it's already generic over name/photoUrl,
// no author-specific logic in it worth duplicating.
export function NarratorCard({ narrator }: { narrator: NarratorSummary }) {
  // One stat per line (books, pages, avg) so every card is symmetrical
  // and nothing gets cut off on the narrow 8-across grid; min-h-12 keeps
  // cards with fewer stats the same height. 10k+ page counts are shortened
  // ("12.3k pages") so a line never runs wider than the card.
  const pages = narrator.totalPages;
  const vitals = [
    `${narrator.booksCount} book${narrator.booksCount === 1 ? "" : "s"}`,
    pages > 0
      ? `${pages >= 10000 ? `${(pages / 1000).toFixed(1).replace(/\.0$/, "")}k` : pages.toLocaleString()} pages`
      : null,
    narrator.avgScore != null ? `${narrator.avgScore.toFixed(2)} avg` : null,
  ].filter((x): x is string => x != null);

  return (
    <Link
      href={`/narrators/${narrator.id}`}
      className="surface-card group flex min-w-0 flex-col items-center gap-2 rounded-xl p-3 text-center"
    >
      <AuthorPhoto
        name={narrator.name}
        photoUrl={narrator.photo_url}
        className="aspect-square w-20 sm:w-24"
        initialClassName="text-2xl"
      />
      <div className="flex h-12 w-full min-w-0 flex-col items-center justify-start gap-0.5">
        <p className={`${fraunces.className} line-clamp-2 w-full text-sm font-semibold leading-snug text-ink-warm`}>
          {narrator.name}
        </p>
      </div>
      <p className="flex min-h-12 w-full min-w-0 flex-col items-center text-xs leading-4 text-ink-warm-faint">
        {vitals.map((stat) => (
          <span key={stat} className="whitespace-nowrap">
            {stat}
          </span>
        ))}
      </p>
    </Link>
  );
}
