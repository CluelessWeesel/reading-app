import Link from "next/link";
import { WidgetCard } from "./WidgetCard";
import type { NewVoices } from "../seasonMath";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <circle cx="10" cy="7" r="3" stroke="currentColor" strokeWidth="1.4" />
    <path d="M4.5 16.5a5.5 5.5 0 0 1 11 0 M15.5 3.5v3 M14 5h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

// Authors read for the first time in the last three months.
export function NewVoicesWidget({ newVoices }: { newVoices: NewVoices | null }) {
  if (!newVoices) return null;
  const more = newVoices.count - newVoices.voices.length;

  return (
    <WidgetCard title="New voices" accent="blue" icon={ICON} compact>
      <p className="mb-2 text-sm text-ink-warm">
        {newVoices.count} new author{newVoices.count === 1 ? "" : "s"} this season
      </p>
      <ul className="space-y-0.5">
        {newVoices.voices.map((v) => (
          <li key={v.author} className="truncate text-xs text-ink-warm-faint">
            {v.authorId != null ? (
              <Link href={`/authors/${v.authorId}`} className="text-ink-warm hover:underline">
                {v.author}
              </Link>
            ) : (
              <span className="text-ink-warm">{v.author}</span>
            )}{" "}
            · {v.title}
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-1 text-[11px] text-ink-warm-faint">+{more} more</p>}
    </WidgetCard>
  );
}

NewVoicesWidget.size = "compact" as const;
