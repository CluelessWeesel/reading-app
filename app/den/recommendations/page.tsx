import Link from "next/link";
import { requireUserId } from "@/lib/auth";
import { getReceived, getSent } from "@/lib/recommendations";
import { CoverThumb } from "../../shared/CoverThumb";
import { fraunces } from "../../shared/fonts";
import { RecommendedTray } from "../../tbr/RecommendedTray";

export const dynamic = "force-dynamic";

function fmtDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const STATUS_LABEL = { accepted: "Added", dismissed: "Passed", pending: "Waiting" } as const;

export default async function DenRecommendationsPage() {
  const userId = await requireUserId();
  const [received, sent] = await Promise.all([getReceived(userId), getSent(userId)]);
  const pending = received.filter((r) => r.status === "pending");
  const answered = received.filter((r) => r.status !== "pending");

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {pending.length > 0 && <RecommendedTray recs={pending} />}

      <section>
        <h2 className={`${fraunces.className} mb-1 text-xl font-semibold text-ink-warm`}>Received</h2>
        <p className="mb-3 text-xs text-ink-warm-faint">Only you see what you added or passed on.</p>
        {answered.length === 0 && pending.length === 0 ? (
          <p className="rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
            Nothing yet. When someone recommends you a book, it shows up here and on your TBR.
          </p>
        ) : answered.length === 0 ? (
          <p className="text-sm text-ink-warm-faint">Nothing answered yet.</p>
        ) : (
          <ul className="surface-flat divide-y divide-gold rounded-xl">
            {answered.map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-4 py-3">
                <CoverThumb title={r.title} coverUrl={r.coverUrl} className="aspect-[2/3] w-9 shadow-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium italic text-ink-warm">{r.title}</p>
                  <p className="truncate text-xs text-ink-warm-faint">
                    from {r.from} · {fmtDay(r.sentOn)}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-ink-warm-faint">{STATUS_LABEL[r.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className={`${fraunces.className} mb-1 text-xl font-semibold text-ink-warm`}>Sent</h2>
        <p className="mb-3 text-xs text-ink-warm-faint">
          You won&apos;t hear what they do with it -- if they read it, it shows in the{" "}
          <Link href="/den" className="underline decoration-dotted underline-offset-4 hover:text-ink-warm">
            activity feed
          </Link>{" "}
          as recommended by you.
        </p>
        {sent.length === 0 ? (
          <p className="rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
            Nothing sent yet. Use Recommend on any book in your library or on its page.
          </p>
        ) : (
          <ul className="surface-flat divide-y divide-gold rounded-xl">
            {sent.map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-4 py-3">
                <CoverThumb title={r.title} coverUrl={r.coverUrl} className="aspect-[2/3] w-9 shadow-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium italic text-ink-warm">{r.title}</p>
                  <p className="truncate text-xs text-ink-warm-faint">
                    to{" "}
                    <Link href={`/u/${r.toHandle}`} className="hover:underline">
                      {r.to}
                    </Link>{" "}
                    · {fmtDay(r.sentOn)}
                  </p>
                  {r.note && <p className="mt-0.5 line-clamp-2 text-xs italic text-ink-warm-muted">&ldquo;{r.note}&rdquo;</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
