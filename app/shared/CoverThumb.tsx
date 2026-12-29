import { fraunces } from "./fonts";
import { coverGradient } from "./coverPalette";
import { ReadNumberBadge } from "./ReadNumberBadge";

// Read-only cover thumbnail -- for contexts like drill-down lists or the
// author bookshelf where nothing should be editable, unlike the full
// interactive <Cover>.
export function CoverThumb({
  title,
  coverUrl,
  className = "aspect-[2/3] w-8",
  fillClassName = "",
  readNumber,
}: {
  title: string;
  coverUrl: string | null;
  className?: string;
  // Transparent by default (so a container with its own background --
  // e.g. a Home altar panel's sampled cover color -- shows through);
  // pass an explicit color class for a spot that wants a solid backing.
  fillClassName?: string;
  // Which read of the book this is -- "#2" and up shows a corner badge.
  readNumber?: number | null;
}) {
  return (
    <div
      className={`@container relative shrink-0 overflow-hidden rounded ${
        coverUrl
          ? fillClassName
          : `flex items-center justify-center bg-gradient-to-br shadow-sm ring-1 ring-black/10 dark:ring-white/10 ${coverGradient(title)}`
      } ${className}`}
    >
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={coverUrl}
          alt={`Cover of ${title}`}
          loading="lazy"
          draggable={false}
          className="h-full w-full object-contain"
        />
      ) : (
        <span className={`${fraunces.className} text-xs font-semibold text-black/25 dark:text-white/25`}>
          {title.charAt(0)}
        </span>
      )}
      <ReadNumberBadge readNumber={readNumber} />
    </div>
  );
}
