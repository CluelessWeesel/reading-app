import { fraunces } from "../../shared/fonts";
import { getAuthorPhotoMap } from "../../shared/authorPhotos";
import { getNarratorPhotoMap } from "../../shared/narratorPhotos";
import { SectionLink } from "../../shared/ReadOnlyContext";
import { getAwardsName } from "@/lib/names";
import { getAmendments, getCategories, getSealedYears, getWeeselRows } from "../data";
import { computeYearCategoryBlocks } from "../weeselMath";
import { AmendControl } from "./AmendControl";
import { CategoryBlock } from "./CategoryBlock";

// One year's awards for one reader -- their own (/weesels/<year>) or, with
// readOnly, a shared owner's (/u/<handle>/weesels/<year>): no share
// downloads, amendments or amend controls for a viewer.
export async function WeeselYearView({ userId, year, readOnly = false }: { userId: string; year: number; readOnly?: boolean }) {
  const [categories, sealedYears, rows, photos, narratorPhotos, amendments] = await Promise.all([
    getCategories(),
    getSealedYears(userId),
    getWeeselRows(userId),
    getAuthorPhotoMap(),
    getNarratorPhotoMap(),
    getAmendments(userId, year),
  ]);
  const awardsName = await getAwardsName(userId);
  const sealed = sealedYears.has(year);
  const yearRows = rows.filter((r) => r.year === year);
  const blocks = computeYearCategoryBlocks(year, rows, categories);
  const hasAnyData = yearRows.length > 0;

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <SectionLink
          href="/weesels"
          className="text-sm text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
        >
          ← The {awardsName}
        </SectionLink>

        <header className="mb-6 mt-3 flex items-start justify-between gap-4">
          <div>
            <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>{year} {awardsName}</h1>
            <p className="mt-1 text-sm text-ink-warm-faint">{sealed ? "Sealed" : "In season"}</p>
          </div>
          {sealed && hasAnyData && !readOnly && (
            <a
              href={`/api/weesels/${year}/share`}
              download
              className="mt-1 shrink-0 rounded-full border border-gold px-3 py-1.5 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
            >
              Share this year
            </a>
          )}
        </header>

        {!hasAnyData ? (
          <p className="rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
            The {year} {awardsName} are still in season — check back once the year wraps.
          </p>
        ) : (
          <div className="space-y-4">
            {blocks.map((block) => (
              <CategoryBlock key={block.category.id} block={block} photos={photos} narratorPhotos={narratorPhotos} year={year} readOnly={readOnly} />
            ))}
          </div>
        )}

        {sealed && hasAnyData && !readOnly && (
          <div className="mt-6">
            {amendments.length > 0 && (
              <div className="mb-4 rounded-xl border border-gold bg-surface-1 p-4">
                <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-warm-faint">Amendments</h2>
                <ul className="space-y-2">
                  {amendments.map((a) => (
                    <li key={a.id} className="text-xs text-ink-warm-faint">
                      <span className="text-ink-warm-muted">{a.amended_at}</span>
                      {a.category_name && <span> · {a.category_name}</span>} — {a.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <AmendControl year={year} blocks={blocks} />
          </div>
        )}
      </div>
    </div>
  );
}
