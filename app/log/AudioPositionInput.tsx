"use client";

import { useState } from "react";
import { AudioLengthField } from "../shared/AudioLengthField";
import { formatMinutes, hmToMinutes, minutesToPercent } from "../shared/audioLength";
import type { CurrentBookForLog } from "./types";

const bigInput =
  "w-full rounded-lg border border-gold bg-surface-1 px-4 py-3 text-center text-2xl text-ink-warm outline-none focus:ring-2 focus:ring-accent/40";

async function patchBook(bookId: number, body: Record<string, unknown>): Promise<boolean> {
  const res = await fetch(`/api/current-books/${bookId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  return Boolean(res?.ok);
}

// An audiobook's "where are you up to" on the log page. With a length it
// asks for a time (hours + minutes) and hands the parent the percent that
// works out to -- progress is still stored as a percent -- unless the book
// was flipped to percent. Without a length it asks for a percent, with a
// shortcut to add the length right here.
export function AudioPositionInput({
  book,
  id,
  value,
  onChange,
  onBookChanged,
  questionSuffix = "",
}: {
  book: CurrentBookForLog;
  id: string;
  // The percent, as the parent's input string ("" = nothing entered).
  value: string;
  onChange: (percent: string) => void;
  onBookChanged: (bookId: number, patch: Partial<CurrentBookForLog>) => void;
  questionSuffix?: string;
}) {
  const length = book.audio_minutes;
  const byTime = length != null && !book.log_by_percent;
  const [hm, setHm] = useState({ hours: "", minutes: "" });
  const [addingLength, setAddingLength] = useState(false);
  const [newLength, setNewLength] = useState<number | null>(null);
  const [lengthError, setLengthError] = useState<string | null>(null);

  // The parent clears the value after a save -- clear the time boxes with it.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value === "") setHm({ hours: "", minutes: "" });
  }

  function changeTime(next: { hours: string; minutes: string }) {
    setHm(next);
    const listened = hmToMinutes(next.hours, next.minutes);
    onChange(listened == null || length == null ? "" : String(minutesToPercent(listened, length)));
  }

  async function setMode(percent: boolean) {
    if (percent === book.log_by_percent) return;
    onChange("");
    setHm({ hours: "", minutes: "" });
    onBookChanged(book.book_id, { log_by_percent: percent });
    if (!(await patchBook(book.book_id, { log_by_percent: percent }))) {
      onBookChanged(book.book_id, { log_by_percent: !percent });
    }
  }

  async function saveLength() {
    if (newLength == null) return setLengthError("Enter the length in hours and minutes.");
    setLengthError(null);
    if (!(await patchBook(book.book_id, { audio_minutes: newLength, log_by_percent: false }))) {
      return setLengthError("Couldn't save that.");
    }
    onChange("");
    onBookChanged(book.book_id, { audio_minutes: newLength, log_by_percent: false });
    setAddingLength(false);
  }

  const toggle =
    length != null ? (
      <div className="flex gap-1 rounded-full border border-gold bg-surface-1 p-0.5 text-xs">
        {([false, true] as const).map((percent) => (
          <button
            key={String(percent)}
            type="button"
            onClick={() => setMode(percent)}
            aria-pressed={book.log_by_percent === percent}
            className={`rounded-full px-2.5 py-0.5 transition ${
              book.log_by_percent === percent ? "bg-accent text-on-accent" : "text-ink-warm-muted hover:text-ink-warm"
            }`}
          >
            {percent ? "%" : "Time"}
          </button>
        ))}
      </div>
    ) : null;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="block text-sm font-medium text-ink-warm" htmlFor={byTime ? `${id}-h` : id}>
          {byTime ? "Where are you up to?" : "What percent?"}
          {questionSuffix}
        </label>
        {toggle}
      </div>

      {byTime ? (
        <>
          <div className="flex items-center gap-2">
            <input
              id={`${id}-h`}
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="0"
              value={hm.hours}
              onChange={(e) => changeTime({ ...hm, hours: e.target.value })}
              className={bigInput}
            />
            <span className="text-sm text-ink-warm-faint">hrs</span>
            <input
              id={`${id}-m`}
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              placeholder="0"
              aria-label="Minutes"
              value={hm.minutes}
              onChange={(e) => changeTime({ ...hm, minutes: e.target.value })}
              className={bigInput}
            />
            <span className="text-sm text-ink-warm-faint">mins</span>
          </div>
          <p className="mt-1 text-xs text-ink-warm-faint">
            of {formatMinutes(length)}
            {value !== "" && ` · ${Number(value)}%`}
          </p>
        </>
      ) : (
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={bigInput}
        />
      )}

      {length == null &&
        (addingLength ? (
          <div className="mt-2 space-y-2 rounded-lg bg-hover p-3">
            <AudioLengthField id={`${id}-length`} label="Audiobook length" minutes={null} onChange={setNewLength} />
            {lengthError && <p className="text-xs text-red-600 dark:text-red-400">{lengthError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={saveLength}
                className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-on-accent"
              >
                Save length
              </button>
              <button
                type="button"
                onClick={() => setAddingLength(false)}
                className="rounded-full border border-gold px-3 py-1 text-xs text-ink-warm-muted hover:bg-hover"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAddingLength(true)}
            className="mt-1 text-xs text-ink-warm-faint underline decoration-dotted underline-offset-4 hover:text-ink-warm"
          >
            Add length to log by time
          </button>
        ))}
    </div>
  );
}
