import Link from "next/link";
import type { ReactNode } from "react";
import { CoverThumb } from "@/app/shared/CoverThumb";
import { fraunces } from "@/app/shared/fonts";
import { StarRating } from "@/app/library/StarRating";
import type { Overlap } from "../../overlapMath";
import { RatedSideBySide } from "./RatedSideBySide";

// Everything your two shelves have in common, all-time (not tied to the
// head-to-head's year picker). Each block hides when it has nothing.

function Block({ title, blurb, children }: { title: string; blurb?: string; children: ReactNode }) {
  return (
    <section className="surface-flat rounded-xl p-4">
      <h3 className={`${fraunces.className} text-lg font-semibold text-ink-warm`}>{title}</h3>
      {blurb && <p className="mb-3 text-xs text-ink-warm-faint">{blurb}</p>}
      {!blurb && <div className="mb-3" />}
      {children}
    </section>
  );
}

function CoverRow({
  books,
  caption,
}: {
  books: { title: string; author: string | null; coverUrl: string | null }[];
  caption?: (i: number) => ReactNode;
}) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
      {books.map((b, i) => (
        <div key={`${b.title}-${i}`} className="min-w-0">
          <CoverThumb title={b.title} coverUrl={b.coverUrl} className="aspect-[2/3] w-full shadow-md" />
          <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug text-ink-warm">{b.title}</p>
          {b.author && <p className="truncate text-[11px] text-ink-warm-faint">{b.author}</p>}
          {caption?.(i)}
        </div>
      ))}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="surface-flat rounded-xl px-3 py-3 text-center">
      <p className={`${fraunces.className} text-3xl font-semibold text-ink-warm`}>{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-warm-faint">{label}</p>
    </div>
  );
}

export function SharedShelf({ overlap, them, handle, theirTbrShared }: { overlap: Overlap; them: string; handle: string; theirTbrShared: boolean }) {
  const o = overlap;
  const fights = o.bothRead.filter((b) => b.myScore != null && b.theirScore != null && Math.abs(b.myScore - b.theirScore) >= 1.5).length;

  return (
    <div className="mt-14">
      <div className="mb-4 flex items-center gap-3">
        <h2 className={`${fraunces.className} shrink-0 text-2xl font-semibold text-ink-warm sm:text-3xl`}>The shared shelf</h2>
        <div className="h-px flex-1 bg-gold-ink/25" />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={String(o.bothRead.length)} label="Read by both" />
        <Stat value={o.tasteMatch ? `${o.tasteMatch.percent}%` : "--"} label="Taste match" />
        <Stat value={String(fights)} label="Big disagreements" />
        <Stat value={String(o.sharedAuthors.length)} label="Authors in common" />
      </div>

      <div className="space-y-4">
        {o.readingTogether && o.readingTogether.length > 0 && (
          <Block title="Reading it together right now" blurb={`You and ${them} both have these on the go.`}>
            <CoverRow books={o.readingTogether} />
          </Block>
        )}

        {o.bothRead.length > 0 ? (
          <Block title="Rated side by side" blurb={`${o.bothRead.length} book${o.bothRead.length === 1 ? "" : "s"} you've both finished. Gap is your score minus theirs.`}>
            <RatedSideBySide books={o.bothRead} them={them} />
          </Block>
        ) : (
          <Block title="Rated side by side">
            <p className="py-4 text-center text-sm text-ink-warm-faint">No books in common yet -- start with something from the lists below.</p>
          </Block>
        )}

        {o.sharedAuthors.length > 0 && (
          <Block title="Kindred authors" blurb="Writers you've both read -- different books count too.">
            <ul className="space-y-2">
              {o.sharedAuthors.map((a) => {
                const max = Math.max(...o.sharedAuthors.map((x) => Math.max(x.mine, x.theirs)));
                return (
                  <li key={a.author} className="grid grid-cols-[1fr_8rem_1fr] items-center gap-3 text-xs sm:grid-cols-[1fr_12rem_1fr]">
                    <div className="flex items-center justify-end gap-2">
                      <span className="tabular-nums text-ink-warm-faint">{a.mine}</span>
                      <div className="h-2.5 rounded-l-full bg-accent-blue" style={{ width: `${(a.mine / max) * 100}%` }} />
                    </div>
                    <span className="truncate text-center font-medium text-ink-warm">{a.author}</span>
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 rounded-r-full bg-accent-coral" style={{ width: `${(a.theirs / max) * 100}%` }} />
                      <span className="tabular-nums text-ink-warm-faint">{a.theirs}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Block>
        )}

        {o.theirReadOnMyTbr.length > 0 && (
          <Block title={`On your TBR, ${them} has read it`} blurb={`${them}'s verdict, before you commit.`}>
            <CoverRow
              books={o.theirReadOnMyTbr}
              caption={(i) => (
                <span className="text-[11px]">
                  <StarRating score={o.theirReadOnMyTbr[i].theirScore} />
                </span>
              )}
            />
          </Block>
        )}

        {o.myReadOnTheirTbr && o.myReadOnTheirTbr.length > 0 && (
          <Block title={`On ${them}'s TBR, you've read it`} blurb="Your verdict -- maybe tell them.">
            <CoverRow
              books={o.myReadOnTheirTbr}
              caption={(i) => (
                <span className="text-[11px]">
                  <StarRating score={o.myReadOnTheirTbr![i].myScore} />
                </span>
              )}
            />
          </Block>
        )}

        {o.bothTbr && o.bothTbr.length > 0 && (
          <Block title="On both your TBRs" blurb="Buddy read, anyone?">
            <CoverRow books={o.bothTbr} />
          </Block>
        )}

        {o.steal.length > 0 && (
          <Block title={`Steal from ${them}'s shelf`} blurb={`${them}'s 4½ and 5 star reads you haven't read or queued.`}>
            <CoverRow
              books={o.steal}
              caption={(i) => (
                <span className="text-[11px]">
                  <StarRating score={o.steal[i].theirScore} />
                </span>
              )}
            />
          </Block>
        )}

        {o.bothDnf.length > 0 && (
          <Block title="You both gave up on" blurb="Agreed, at least, on these.">
            <CoverRow books={o.bothDnf} />
          </Block>
        )}

        {!theirTbrShared && (
          <p className="text-center text-xs text-ink-warm-faint">
            {them} doesn&apos;t share their TBR, so TBR matches only go one way.{" "}
            <Link href={`/u/${handle}`} className="underline decoration-dotted underline-offset-4 hover:text-ink-warm">
              See what they share
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
