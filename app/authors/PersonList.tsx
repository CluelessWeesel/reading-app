import Link from "next/link";
import { fraunces } from "../shared/fonts";
import { AuthorPhoto } from "./AuthorPhoto";

type Person = {
  id: number;
  name: string;
  photo_url: string | null;
  booksCount: number;
  totalPages: number;
  avgScore: number | null;
  mostRecentFinish: string | null;
};

function lastRead(iso: string | null): string {
  if (!iso) return "--";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// The List view of /authors and /narrators (NarratorCard reuses AuthorPhoto
// the same way): one row each, more on screen than the cards. On a phone the
// number columns give way to a small line under the name, so the name gets
// the whole width.
export function PersonList({ people, hrefBase }: { people: Person[]; hrefBase: "/authors" | "/narrators" }) {
  return (
    <div className="surface-flat overflow-hidden rounded-xl">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gold text-left text-[10px] uppercase tracking-wide text-ink-warm-faint">
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Books</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Pages</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Avg</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Last read</th>
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id} className="border-b border-gold last:border-0 hover:bg-hover">
              <td className="max-w-0 px-3 py-1.5">
                <Link href={`${hrefBase}/${p.id}`} className="flex min-w-0 items-center gap-3">
                  <AuthorPhoto name={p.name} photoUrl={p.photo_url} className="aspect-square w-8 shrink-0" initialClassName="text-xs" />
                  <span className="min-w-0">
                    <span className={`${fraunces.className} block font-semibold text-ink-warm sm:truncate`}>{p.name}</span>
                    <span className="block text-xs text-ink-warm-faint sm:hidden">
                      {p.booksCount} book{p.booksCount === 1 ? "" : "s"}
                      {p.avgScore != null ? ` · ${p.avgScore.toFixed(2)} avg` : ""}
                    </span>
                  </span>
                </Link>
              </td>
              <td className="hidden px-3 py-1.5 text-right tabular-nums text-ink-warm sm:table-cell">{p.booksCount}</td>
              <td className="hidden px-3 py-1.5 text-right tabular-nums text-ink-warm-muted sm:table-cell">
                {p.totalPages > 0 ? p.totalPages.toLocaleString() : "--"}
              </td>
              <td className="hidden px-3 py-1.5 text-right tabular-nums text-ink-warm-muted sm:table-cell">
                {p.avgScore != null ? p.avgScore.toFixed(2) : "--"}
              </td>
              <td className="hidden whitespace-nowrap px-3 py-1.5 text-right text-ink-warm-muted sm:table-cell">
                {lastRead(p.mostRecentFinish)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
