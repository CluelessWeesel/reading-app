"use client";

import { useState } from "react";
import Link from "next/link";
import { COMPARE_YEARS, SEASON_WINDOWS, type NewVoicesWindow, type SeasonWindow } from "../seasonMath";
import { SeasonToggle } from "./SeasonToggle";

const WINDOW_OPTIONS = SEASON_WINDOWS.map((w) => ({ value: w, label: `${w}mo` }));
const SORT_OPTIONS = [
  { value: "newest" as const, label: "Newest" },
  { value: "best" as const, label: "Best" },
];
const COMPARE_OPTIONS = COMPARE_YEARS.map((k) => ({ value: String(k), label: `${k}y` }));

export function NewVoicesList({ byWindow }: { byWindow: Record<SeasonWindow, NewVoicesWindow | null> }) {
  const [window, setWindow] = useState<SeasonWindow>("3");
  const [sort, setSort] = useState<"newest" | "best">("newest");
  const [back, setBack] = useState("1");
  const data = byWindow[window];
  const compare = data?.compare.find((c) => String(c.yearsBack) === back);
  const shown = data ? data[sort] : [];
  const more = data ? data.count - shown.length : 0;

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
        <SeasonToggle options={WINDOW_OPTIONS} value={window} onChange={setWindow} activeClass="bg-accent-blue" />
        <SeasonToggle options={SORT_OPTIONS} value={sort} onChange={setSort} activeClass="bg-accent-blue" />
      </div>
      {!data ? (
        <p className="text-xs text-ink-warm-faint">No new authors in this stretch.</p>
      ) : (
        <>
          <ul className="space-y-0.5">
            {shown.map((v) => (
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
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-ink-warm-faint">
            <span>
              {more > 0 ? `+${more} more · ` : ""}
              {data.count} new vs {compare?.count ?? 0} in the same {window === "1" ? "month" : `${window} months`} of{" "}
              {compare?.year}
            </span>
            <SeasonToggle options={COMPARE_OPTIONS} value={back} onChange={setBack} activeClass="bg-accent-blue" />
          </div>
        </>
      )}
    </>
  );
}
