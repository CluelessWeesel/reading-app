"use client";

import { useState } from "react";

// A shared review in the activity feed: the first couple of lines, with
// the rest dropping open in place.
export function ReviewSnippet({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 180 || text.includes("\n");
  return (
    <div className="mt-1.5 rounded-lg border-l-2 border-gold bg-surface-1/60 px-3 py-2">
      <p className={`whitespace-pre-line text-sm italic leading-relaxed text-ink-warm-muted ${open ? "" : "line-clamp-2"}`}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm">
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
