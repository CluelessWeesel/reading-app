import Link from "next/link";
import { notFound } from "next/navigation";
import { pool } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { CoverThumb } from "@/app/shared/CoverThumb";
import { fraunces } from "@/app/shared/fonts";
import { FORMAT_LABELS } from "@/app/shared/formatLabels";
import { genreColor } from "@/app/shared/genreColors";
import { StarRating } from "@/app/library/StarRating";

export const dynamic = "force-dynamic";

type SharedBook = {
  title: string;
  author: string | null;
  series: string | null;
  series_number: number | null;
  genre: string | null;
  format_type: string | null;
  page_count: number | null;
  cover_url: string | null;
  read_number: number | null;
  score: number | null;
  date_started: string | null;
  date_finished: string | null;
  review: string;
};

function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// A book in someone's shared Library, opened because they shared its review
// -- so it exists only for books with a shared review, and shows only the
// public basics plus that review.
export default async function SharedBookPage({ params }: { params: Promise<{ handle: string; id: string }> }) {
  const { handle, id } = await params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) notFound();
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle(handle);
  if (!profile || !(await canView(viewerId, profile.userId, "library"))) notFound();

  const { rows } = await pool.query<SharedBook>(
    `select title, author, series, series_number::float8 as series_number, genre, format_type, page_count, cover_url, read_number,
            score::float8 as score, to_char(date_started, 'YYYY-MM-DD') as date_started,
            to_char(date_finished, 'YYYY-MM-DD') as date_finished, review
     from books
     where book_id = $1 and user_id = $2 and review_shared and nullif(trim(review), '') is not null`,
    [bookId, profile.userId]
  );
  const b = rows[0];
  if (!b) notFound();

  const started = fmtDate(b.date_started);
  const finished = fmtDate(b.date_finished);

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 text-sm">
          <Link href={`/u/${profile.handle}/library`} className="text-ink-warm-faint hover:text-ink-warm hover:underline">
            ← {profile.displayName}&apos;s library
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-[180px_1fr]">
          <CoverThumb title={b.title} coverUrl={b.cover_url} readNumber={b.read_number} className="aspect-[2/3] w-40 shadow-lg sm:w-full" />
          <div>
            <h1 className={`${fraunces.className} text-3xl font-semibold leading-tight text-ink-warm sm:text-4xl`}>{b.title}</h1>
            {b.author && <p className="mt-1 text-lg text-ink-warm-muted">{b.author}</p>}
            {b.series && (
              <p className="text-sm italic text-ink-warm-faint">
                {b.series}
                {b.series_number != null && ` #${b.series_number}`}
              </p>
            )}
            <div className="mt-3 text-xl">
              <StarRating score={b.score} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {b.genre && (
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink-warm-faint">Genre</dt>
                  <dd className="flex items-center gap-1.5 text-ink-warm">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: genreColor(b.genre) }} />
                    {b.genre}
                  </dd>
                </div>
              )}
              {b.format_type && (
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink-warm-faint">Format</dt>
                  <dd className="text-ink-warm">
                    {FORMAT_LABELS[b.format_type] ?? b.format_type}
                    {b.page_count != null && ` · ${b.page_count.toLocaleString()} pages`}
                  </dd>
                </div>
              )}
              {started && (
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink-warm-faint">Started</dt>
                  <dd className="text-ink-warm">{started}</dd>
                </div>
              )}
              {finished && (
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink-warm-faint">Finished</dt>
                  <dd className="text-ink-warm">{finished}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        <section className="surface-flat mt-8 rounded-xl p-5 sm:p-6">
          <h2 className={`${fraunces.className} mb-3 text-xl font-semibold text-ink-warm`}>{profile.displayName}&apos;s review</h2>
          <p className="whitespace-pre-line leading-relaxed text-ink-warm">{b.review}</p>
        </section>
      </div>
    </div>
  );
}
