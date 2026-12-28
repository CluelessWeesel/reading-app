// Audiobook lengths are stored as whole minutes (books/tbr.audio_minutes)
// and typed as hours + minutes. Progress itself stays a percent
// (current_books.position) -- these just convert a time to and from it.

export function hmToMinutes(hours: string, minutes: string): number | null {
  const h = hours.trim() ? Number(hours) : 0;
  const m = minutes.trim() ? Number(minutes) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0) return null;
  if (!hours.trim() && !minutes.trim()) return null;
  return Math.round(h * 60 + m);
}

export function minutesToHm(total: number | null): { hours: string; minutes: string } {
  if (total == null) return { hours: "", minutes: "" };
  return { hours: String(Math.floor(total / 60)), minutes: String(Math.round(total % 60)) };
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// Two decimals: a minute of a long audiobook is well under 1%.
export function minutesToPercent(listened: number, length: number): number {
  return Math.round((listened / length) * 10000) / 100;
}

export function percentToMinutes(percent: number, length: number): number {
  return Math.round((percent / 100) * length);
}
