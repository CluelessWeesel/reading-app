"use client";

import { useId, useMemo, useRef, useState } from "react";
import { fieldClass } from "./formControls";

// Every subgenre in use, with the genre it was used under -- one entry per
// (genre, subgenre) pair, n = how many books carry it.
export type SubgenreUse = { genre: string | null; subgenre: string; n: number };

// A text box with a dropdown of known subgenres: the ones already used under
// the chosen genre first (most used first), then every other one A-Z.
// Anything typed that isn't in the list is kept as a new subgenre.
export function SubgenreInput({
  value,
  onChange,
  genre,
  uses,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  genre: string | null;
  uses: SubgenreUse[];
  id?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const { forGenre, others } = useMemo(() => {
    const underGenre = new Map<string, number>();
    const all = new Set<string>();
    for (const u of uses) {
      all.add(u.subgenre);
      if (genre && u.genre === genre) underGenre.set(u.subgenre, (underGenre.get(u.subgenre) ?? 0) + u.n);
    }
    const q = value.trim().toLowerCase();
    const match = (s: string) => !q || s.toLowerCase().includes(q);
    const forGenre = [...underGenre].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s).filter(match);
    const others = [...all].filter((s) => !underGenre.has(s) && match(s)).sort((a, b) => a.localeCompare(b));
    return { forGenre, others };
  }, [uses, genre, value]);

  const flat = [...forGenre, ...others];

  function pick(s: string) {
    onChange(s);
    setOpen(false);
    setActive(-1);
  }

  const option = (s: string, i: number) => (
    <li
      key={s}
      id={`${listId}-${i}`}
      role="option"
      aria-selected={i === active}
      // Before the input's blur closes the list.
      onPointerDown={(e) => {
        e.preventDefault();
        pick(s);
      }}
      className={`cursor-pointer px-3 py-1.5 text-sm ${i === active ? "bg-hover text-ink-warm" : "text-ink-warm-muted hover:bg-hover hover:text-ink-warm"}`}
    >
      {s}
    </li>
  );

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        className={fieldClass()}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, flat.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === "Enter" && open && active >= 0) {
            e.preventDefault();
            pick(flat[active]);
          } else if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && flat.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-lg border border-gold bg-surface-3 py-1 shadow-lg"
        >
          {forGenre.length > 0 && (
            <li role="presentation" className="px-3 pb-0.5 pt-1 text-[10px] uppercase tracking-wide text-ink-warm-faint">
              Used with {genre}
            </li>
          )}
          {forGenre.map((s, i) => option(s, i))}
          {forGenre.length > 0 && others.length > 0 && (
            <li role="presentation" className="mt-1 border-t border-gold px-3 pb-0.5 pt-1.5 text-[10px] uppercase tracking-wide text-ink-warm-faint">
              Other subgenres
            </li>
          )}
          {others.map((s, i) => option(s, forGenre.length + i))}
        </ul>
      )}
    </div>
  );
}
