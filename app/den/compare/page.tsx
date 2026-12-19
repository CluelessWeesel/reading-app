import Link from "next/link";
import { requireUserId } from "@/lib/auth";
import { fraunces } from "../../shared/fonts";
import { getCompareCandidates } from "../compareData";

export const dynamic = "force-dynamic";

export default async function DenCompareIndexPage() {
  const people = await getCompareCandidates(await requireUserId());

  if (people.length === 0) {
    return (
      <p className="mx-auto max-w-3xl rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
        Nobody shares their Stats yet -- once someone does, you can go head to head here.
      </p>
    );
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-2">
      {people.map((p) => (
        <Link
          key={p.handle}
          href={`/den/compare/${p.handle}`}
          className="surface-card group block rounded-xl p-5 no-underline hover:no-underline"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-warm-faint">You vs</p>
          <p className={`${fraunces.className} text-2xl font-semibold text-accent-coral`}>{p.displayName}</p>
          <div className="mt-3 flex gap-5 text-sm">
            <div>
              <p className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>{p.inCommon}</p>
              <p className="text-[11px] text-ink-warm-faint">books in common</p>
            </div>
            <div>
              <p className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>{p.match != null ? `${p.match}%` : "--"}</p>
              <p className="text-[11px] text-ink-warm-faint">taste match</p>
            </div>
            <div>
              <p className={`${fraunces.className} text-xl font-semibold text-ink-warm`}>{p.theirBooks}</p>
              <p className="text-[11px] text-ink-warm-faint">books on their shelf</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-warm-muted group-hover:text-ink-warm">Go head to head →</p>
        </Link>
      ))}
    </div>
  );
}
