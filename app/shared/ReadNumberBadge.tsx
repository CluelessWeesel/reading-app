// "#2" in a cover's top-right corner for a reread (migration 0056's
// read_number) -- nothing on a first read. A near-black pill with white text
// and a thin white edge reads on any cover, light or dark. Sized from the
// cover's own width (the cover is an @container): just the number on small
// list thumbnails, "#2" from about 40px wide, hidden on the very tiniest.
export function ReadNumberBadge({ readNumber }: { readNumber?: number | null }) {
  if (readNumber == null || readNumber < 2) return null;
  return (
    <span
      aria-label={`Read number ${readNumber}`}
      className="pointer-events-none absolute right-[5%] top-[4%] z-10 hidden rounded-full bg-black/80 px-[0.45em] py-[0.1em] text-[clamp(8px,14cqw,15px)] font-semibold leading-tight text-white shadow-sm ring-1 ring-white/70 @min-[1.5rem]:block"
    >
      <span className="hidden @min-[2.5rem]:inline">#</span>
      {readNumber}
    </span>
  );
}
