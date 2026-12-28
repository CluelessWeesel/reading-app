"use client";

import { useState } from "react";
import { fieldClass, modalLabelClass } from "./formControls";
import { hmToMinutes, minutesToHm } from "./audioLength";

// Hours + minutes boxes for an audiobook's length. Optional -- left blank,
// the book just logs by percent.
export function AudioLengthField({
  id,
  minutes,
  onChange,
  label = "Length (optional)",
}: {
  id: string;
  minutes: number | null;
  onChange: (minutes: number | null) => void;
  label?: string;
}) {
  const [hm, setHm] = useState(() => minutesToHm(minutes));

  function update(next: { hours: string; minutes: string }) {
    setHm(next);
    const total = hmToMinutes(next.hours, next.minutes);
    onChange(total != null && total > 0 ? total : null);
  }

  return (
    <div>
      <label className={modalLabelClass()} htmlFor={`${id}-h`}>
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={`${id}-h`}
          type="number"
          inputMode="numeric"
          min={0}
          placeholder="0"
          className={fieldClass()}
          value={hm.hours}
          onChange={(e) => update({ ...hm, hours: e.target.value })}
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
          className={fieldClass()}
          value={hm.minutes}
          onChange={(e) => update({ ...hm, minutes: e.target.value })}
        />
        <span className="text-sm text-ink-warm-faint">mins</span>
      </div>
    </div>
  );
}
