import { daysBetweenInclusive } from "../shared/isoDate";
import type { ActivityKind } from "./data";

export const KIND_LABEL: Record<ActivityKind, string> = { finished: "finished", started: "started", dnf: "DNF'd" };

// Accent token per kind, as CSS variables (see WidgetCard's accentStyle for
// why not runtime-built Tailwind classes).
export const KIND_ACCENT: Record<ActivityKind, string> = { finished: "green", started: "blue", dnf: "coral" };

// "Today", "Yesterday", "Saturday 14 Dec" (plus the year once it isn't this one).
export function dayHeading(iso: string, today: string): string {
  const diff = daysBetweenInclusive(iso, today) - 1;
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-AU", {
    weekday: "long",
    day: "numeric",
    month: "short",
    ...(iso.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
    timeZone: "UTC",
  });
}

// Compact relative day for small spaces (the home widget): "today", "2d", "3w".
export function shortAgo(iso: string, today: string): string {
  const diff = daysBetweenInclusive(iso, today) - 1;
  if (diff <= 0) return "today";
  if (diff < 14) return `${diff}d`;
  if (diff < 70) return `${Math.round(diff / 7)}w`;
  return `${Math.round(diff / 30)}mo`;
}
