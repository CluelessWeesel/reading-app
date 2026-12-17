import { fraunces } from "../shared/fonts";
import { SectionLink } from "../shared/ReadOnlyContext";

const cardClass =
  "flex flex-col items-center gap-1 rounded-xl border border-gold bg-surface-1 px-6 py-5 text-center transition hover:-translate-y-0.5 hover:bg-hover";

export function WeeselYearCard({
  year,
  sealed,
  winnerCount,
  readOnly = false,
}: {
  year: number;
  sealed: boolean;
  winnerCount: number;
  readOnly?: boolean;
}) {
  const body = (
    <>
      <p className={`${fraunces.className} text-2xl font-semibold text-ink-warm`}>{year}</p>
      <p className="text-xs text-ink-warm-faint">
        {sealed
          ? `Sealed · ${winnerCount} crown${winnerCount === 1 ? "" : "s"}`
          : readOnly
            ? "In season"
            : "In season · run the ceremony"}
      </p>
    </>
  );
  // A viewer can open a sealed year; an unsealed one is only the owner's
  // ceremony to run.
  if (readOnly && !sealed) return <div className={cardClass.replace(/ hover:\S+/g, "")}>{body}</div>;
  return (
    <SectionLink href={sealed ? `/weesels/${year}` : `/weesels/ceremony/${year}`} className={cardClass}>
      {body}
    </SectionLink>
  );
}
