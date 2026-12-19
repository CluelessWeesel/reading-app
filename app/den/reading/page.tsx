import Link from "next/link";
import { requireUserId } from "@/lib/auth";
import { CoverThumb } from "../../shared/CoverThumb";
import { fraunces } from "../../shared/fonts";
import { todayLocalIso } from "../../shared/isoDate";
import { getReadingNow, type ReadingNowBook } from "../data";

export const dynamic = "force-dynamic";

function BookCard({ b }: { b: ReadingNowBook }) {
  const cover = <CoverThumb title={b.title} coverUrl={b.coverUrl} className="aspect-[2/3] w-full shadow-md" fillClassName="bg-surface-2" />;
  return (
    <div className="flex flex-col">
      {b.person.isMe ? (
        <Link href={`/books/${b.bookId}`} className="block">
          {cover}
        </Link>
      ) : (
        cover
      )}
      <p className={`${fraunces.className} mt-2 line-clamp-2 text-sm font-semibold leading-snug text-ink-warm`}>{b.title}</p>
      {b.author && <p className="truncate text-xs text-ink-warm-faint">{b.author}</p>}
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gold-ink/15">
        <div className="h-full rounded-full bg-accent" style={{ width: `${b.percent}%` }} />
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-ink-warm-faint">
        {Math.round(b.percent)}%{b.day != null && ` · day ${b.day}`}
      </p>
    </div>
  );
}

export default async function DenReadingPage() {
  const viewerId = await requireUserId();
  const books = await getReadingNow(viewerId, todayLocalIso());

  // Already ordered others-then-you; group consecutive books by person.
  const groups: { person: ReadingNowBook["person"]; books: ReadingNowBook[] }[] = [];
  for (const b of books) {
    const last = groups[groups.length - 1];
    if (last?.person.userId === b.person.userId) last.books.push(b);
    else groups.push({ person: b.person, books: [b] });
  }

  if (groups.length === 0) {
    return (
      <p className="rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
        Nobody is reading anything right now.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map((g) => (
        <section key={g.person.userId} className="surface-flat rounded-xl p-4">
          <h2 className="mb-3 text-sm font-semibold text-ink-warm">
            {g.person.isMe ? (
              <span className="rounded-full border border-gold px-2 py-0.5 text-xs font-medium text-ink-warm-muted">You</span>
            ) : (
              <Link href={`/u/${g.person.handle}`} className="hover:underline">
                {g.person.displayName}
              </Link>
            )}
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {g.books.map((b) => (
              <BookCard key={b.bookId} b={b} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
