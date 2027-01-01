import Link from "next/link";
import { fraunces } from "../shared/fonts";
import { AuthorPhoto } from "./AuthorPhoto";
import type { AuthorSummary } from "./types";

export function AuthorCard({ author }: { author: AuthorSummary }) {
  // One stat per line (books, pages, avg) so every card is symmetrical
  // and nothing gets cut off on the narrow 8-across grid; min-h-12 keeps
  // cards with fewer stats the same height. 10k+ page counts are shortened
  // ("12.3k pages") so a line never runs wider than the card.
  const pages = author.totalPages;
  const vitals = [
    `${author.booksCount} book${author.booksCount === 1 ? "" : "s"}`,
    pages > 0
      ? `${pages >= 10000 ? `${(pages / 1000).toFixed(1).replace(/\.0$/, "")}k` : pages.toLocaleString()} pages`
      : null,
    author.avgScore != null ? `${author.avgScore.toFixed(2)} avg` : null,
  ].filter((x): x is string => x != null);

  return (
    <Link
      href={`/authors/${author.id}`}
      className="surface-card group flex min-w-0 flex-col items-center gap-2 rounded-xl p-3 text-center"
    >
      <AuthorPhoto name={author.name} photoUrl={author.photo_url} className="aspect-square w-20 sm:w-24" initialClassName="text-2xl" />
      {/* Fixed-height text block, same trick as BookCard -- keeps every
          card's footer at the same offset regardless of name length.
          w-full + min-w-0 are load-bearing here: without them, a flex/grid
          child defaults to its content's natural width, so a long name
          would overflow past the card into its neighbour instead of
          wrapping/clipping within it. */}
      <div className="flex h-12 w-full min-w-0 flex-col items-center justify-start gap-0.5">
        <p className={`${fraunces.className} line-clamp-2 w-full text-sm font-semibold leading-snug text-ink-warm`}>{author.name}</p>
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
