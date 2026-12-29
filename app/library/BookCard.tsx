"use client";

import { Cover } from "../shared/Cover";
import { RecommendButton } from "../shared/RecommendButton";
import { BookLink, OwnerLink, useReadOnly } from "../shared/ReadOnlyContext";
import { fraunces } from "../shared/fonts";
import { StarRating } from "./StarRating";
import type { Book } from "../shared/bookTypes";

export function BookCard({
  book,
  onCoverChange,
  onEditRequest,
  sortValueLabel,
}: {
  book: Book;
  onCoverChange: (bookId: number, coverUrl: string | null) => void;
  onEditRequest: (bookId: number) => void;
  sortValueLabel?: string | null;
}) {
  const readOnly = useReadOnly();
  return (
    <div className="frame-book-card group flex flex-col gap-2">
      <BookLink bookId={book.book_id} reviewShared={Boolean(book.review_shared && book.review)} className="mt-[18px] block">
        <Cover
          id={book.book_id}
          title={book.title}
          readNumber={book.read_number}
          coverUrl={book.cover_url}
          onCoverChange={onCoverChange}
          apiPath={`/api/books/${book.book_id}/cover`}
          roundedClassName="rounded-xl"
          className="aspect-[2/3] w-full"
        />
      </BookLink>

      {/* Fixed total height (not a per-line min-height guess) with the
          footer pinned to the bottom via mt-auto -- guarantees every card's
          footer lands at the same pixel offset regardless of title length,
          font-rounding, or whether a book has a series/sort label. */}
      <div className="flex h-32 flex-col gap-0.5 px-0.5">
        <h2 className={`${fraunces.className} line-clamp-2 text-base font-semibold leading-snug text-ink-warm`}>
          <BookLink bookId={book.book_id} reviewShared={Boolean(book.review_shared && book.review)} className="hover:underline">
            {book.title}
          </BookLink>
        </h2>
        <p className="truncate text-sm text-ink-warm-muted">
          {book.author_id != null ? (
            <OwnerLink href={`/authors/${book.author_id}`} className="hover:underline">
              {book.author}
            </OwnerLink>
          ) : (
            book.author
          )}
        </p>
        <p className={`truncate text-xs italic text-ink-warm-faint ${book.series ? "" : "invisible"}`}>
          {book.series ?? " "}
          {book.series && book.series_number != null ? ` #${book.series_number}` : ""}
        </p>

        <div className="mt-auto flex flex-col gap-0.5">
          <div className="flex items-center justify-between text-xs text-ink-warm-faint">
            <span>{book.year_read}</span>
            <StarRating score={book.score} />
          </div>
          {sortValueLabel && (
            <p className="truncate text-xs text-ink-warm-faint">{sortValueLabel}</p>
          )}
        </div>
      </div>

      {!readOnly && (
        <div className="flex items-center justify-center gap-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          <button
            type="button"
            onClick={() => onEditRequest(book.book_id)}
            className="px-0.5 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
          >
            Edit
          </button>
          <RecommendButton bookId={book.book_id} title={book.title} hasScore={book.score != null} variant="icon" />
        </div>
      )}
    </div>
  );
}
