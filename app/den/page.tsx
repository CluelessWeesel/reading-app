import Link from "next/link";
import { requireUserId } from "@/lib/auth";
import { CoverThumb } from "../shared/CoverThumb";
import { todayLocalIso } from "../shared/isoDate";
import { StarRating } from "../library/StarRating";
import { getActivity, type ActivityEvent, type ActivityKind } from "./data";
import { dayHeading, KIND_ACCENT, KIND_LABEL } from "./denFormat";
import { ReviewSnippet } from "./ReviewSnippet";

export const dynamic = "force-dynamic";

const PAGE = 50;
const MAX = 500;
const KINDS: { key: ActivityKind | null; label: string }[] = [
  { key: null, label: "All" },
  { key: "finished", label: "Finished" },
  { key: "started", label: "Started" },
  { key: "dnf", label: "DNF" },
];

type Params = { show?: string; who?: string; n?: string };

function hrefWith(current: Params, change: Partial<Params>): string {
  const next = { ...current, ...change };
  const qs = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])));
  const s = qs.toString();
  return s ? `/den?${s}` : "/den";
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-0.5 text-xs no-underline hover:no-underline ${
        active ? "border-accent bg-accent text-on-accent" : "border-gold bg-surface-2 text-ink-warm-muted hover:text-ink-warm"
      }`}
    >
      {children}
    </Link>
  );
}

function EventRow({ e }: { e: ActivityEvent }) {
  const accent = KIND_ACCENT[e.kind];
  return (
    <li className={`flex gap-4 px-4 py-3 ${e.review ? "items-start" : "items-center"}`}>
      <CoverThumb title={e.title} coverUrl={e.coverUrl} className="aspect-[2/3] w-10 shadow-sm" />
      <div className="min-w-0 flex-1 text-sm text-ink-warm-muted">
        <p className="leading-snug">
          {e.person.isMe ? (
            <span className="font-semibold text-ink-warm">You</span>
          ) : (
            <Link href={`/u/${e.person.handle}`} className="font-semibold text-ink-warm hover:underline">
              {e.person.displayName}
            </Link>
          )}{" "}
          <span
            className="rounded px-1.5 py-px text-[11px] font-medium"
            style={{ background: `var(--accent-${accent}-chip)`, color: `var(--accent-${accent})` }}
          >
            {KIND_LABEL[e.kind]}
          </span>{" "}
          {e.person.isMe ? (
            <Link href={`/books/${e.bookId}`} className="font-medium italic text-ink-warm hover:underline">
              {e.title}
            </Link>
          ) : (
            <span className="font-medium italic text-ink-warm">{e.title}</span>
          )}
          {e.author && <span className="text-ink-warm-faint"> by {e.author}</span>}
          {e.recommendedBy && (
            <span className="text-ink-warm-faint">
              {" · "}recommended by <span className="font-medium text-ink-warm-muted">{e.recommendedBy.isMe ? "you" : e.recommendedBy.name}</span>
            </span>
          )}
        </p>
        {e.review && <ReviewSnippet text={e.review} />}
      </div>
      {e.kind === "finished" && e.score != null && (
        <span className="shrink-0 text-sm">
          <StarRating score={e.score} />
        </span>
      )}
    </li>
  );
}

export default async function DenActivityPage({ searchParams }: { searchParams: Promise<Params> }) {
  const viewerId = await requireUserId();
  const params = await searchParams;
  const kind = KINDS.find((k) => k.key === params.show)?.key ?? null;
  const meOnly = params.who === "me";
  const limit = Math.min(MAX, Math.max(PAGE, Number(params.n) || PAGE));
  const today = todayLocalIso();

  const events = await getActivity(viewerId, today, { limit, kind, meOnly });

  // Consecutive events on the same day share one heading.
  const days: { date: string; events: ActivityEvent[] }[] = [];
  for (const e of events) {
    const last = days[days.length - 1];
    if (last?.date === e.date) last.events.push(e);
    else days.push({ date: e.date, events: [e] });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center gap-1.5">
        {KINDS.map((k) => (
          <Chip key={k.label} href={hrefWith(params, { show: k.key ?? undefined, n: undefined })} active={kind === k.key}>
            {k.label}
          </Chip>
        ))}
        <span className="mx-1 h-4 w-px bg-gold-ink/30" />
        <Chip href={hrefWith(params, { who: undefined, n: undefined })} active={!meOnly}>
          Everyone
        </Chip>
        <Chip href={hrefWith(params, { who: "me", n: undefined })} active={meOnly}>
          Me
        </Chip>
      </div>

      {days.length === 0 ? (
        <p className="rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
          Nothing here yet. Starts, finishes and DNFs show up as they happen.
        </p>
      ) : (
        <div className="space-y-6">
          {days.map((d) => (
            <section key={d.date}>
              <div className="mb-2 flex items-center gap-3">
                <h2 className="section-label shrink-0 text-xs font-semibold text-ink-warm-faint">{dayHeading(d.date, today)}</h2>
                <div className="h-px flex-1 bg-gold-ink/25" />
              </div>
              <ul className="surface-flat divide-y divide-gold rounded-xl">
                {d.events.map((e) => (
                  <EventRow key={`${e.kind}-${e.bookId}`} e={e} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {events.length === limit && limit < MAX && (
        <div className="mt-6 text-center">
          <Link href={hrefWith(params, { n: String(limit + PAGE) })} scroll={false} className="text-sm text-ink-warm-muted underline decoration-dotted underline-offset-4 hover:text-ink-warm">
            Show more
          </Link>
        </div>
      )}
    </div>
  );
}
