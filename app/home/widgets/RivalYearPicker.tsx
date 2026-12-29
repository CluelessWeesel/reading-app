"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RIVAL_YEAR_SETTING } from "../rivalMath";

// The rival year's label, quietly doubling as a picker: any completed year,
// or "Best year" (the default). Saved per reader in app_settings.
export function RivalYearPicker({ year, options, isAuto }: { year: number; options: number[]; isAuto: boolean }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  async function choose(value: string) {
    setSaving(true);
    await fetch("/api/app-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: RIVAL_YEAR_SETTING, value: value === "auto" ? "" : value }),
    }).catch(() => null);
    router.refresh();
    setSaving(false);
  }

  if (options.length < 2) return <span>{year}</span>;

  return (
    <select
      aria-label="Rival year"
      value={isAuto ? "auto" : String(year)}
      disabled={saving}
      onChange={(e) => choose(e.target.value)}
      className="cursor-pointer appearance-none bg-transparent pr-3 text-xs text-ink-warm-faint outline-none hover:text-ink-warm"
      style={{
        backgroundImage: "linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%)",
        backgroundPosition: "right 4px center, right 1px center",
        backgroundSize: "3px 3px, 3px 3px",
        backgroundRepeat: "no-repeat",
      }}
    >
      <option value="auto">{isAuto ? `${year} (best year)` : "Best year"}</option>
      {options.map((y) => (
        <option key={y} value={String(y)}>
          {y}
        </option>
      ))}
    </select>
  );
}
