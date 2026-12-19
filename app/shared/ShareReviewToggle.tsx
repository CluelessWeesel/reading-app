"use client";

// "Share this review" -- reviews are private unless this is ticked. Used in
// the finish flow's review step and in Edit book.
export function ShareReviewToggle({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`mt-2 flex items-start gap-2 text-sm ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="text-ink-warm">Share this review</span>
        <span className="block text-xs text-ink-warm-faint">
          Shows in The Den&apos;s activity and on this book in your shared Library. Off, it stays private.
        </span>
      </span>
    </label>
  );
}
