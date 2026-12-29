"use client";

// The small pill toggles on THE SEASON's cards (same look as Genre diet's).
export function SeasonToggle<T extends string>({
  options,
  value,
  onChange,
  activeClass,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  activeClass: string;
}) {
  return (
    <div className="flex gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
            value === o.value ? `${activeClass} text-on-accent` : "text-ink-warm-faint hover:text-ink-warm"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
