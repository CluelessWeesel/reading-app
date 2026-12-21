// One fixed colour per genre, used by every multi-colour genre chart (Home's
// genre diet, Compare's genre & era, The Den) -- so Fantasy is the same
// purple wherever it appears and two charts can be compared at a glance,
// instead of colours being handed out by rank within each chart. Mid-tones
// chosen to read on both the light and dark themes.
const GENRE_COLORS: Record<string, string> = {
  Fantasy: "#7c4dbd",
  "Sci-Fi": "#1f7fc4",
  "Politics & Society": "#c0392b",
  Classic: "#8d6e3f",
  History: "#c98a1e",
  "Memoir & Biography": "#d0679d",
  Dystopia: "#5f6b7a",
  Philosophy: "#2c9a8c",
  "Narrative Non-Fiction": "#5a8f29",
  "Literary Fiction": "#a0522d",
  "Horror & Thriller": "#9b2c3a",
  "Science & Society": "#3ab0d8",
  "Psychology & Self": "#e0823c",
  Religion: "#a8961f",
  "True Crime": "#5457c8",
  "Historical Fiction": "#c4a35a",
  Western: "#b5651d",
  Romance: "#e2445c",
};

export const OTHER_GENRE_COLOR = "var(--ink-warm-faint)";

// A genre added later without an entry above still gets a stable colour,
// derived from its name.
export function genreColor(genre: string): string {
  const known = GENRE_COLORS[genre];
  if (known) return known;
  let h = 0;
  for (const ch of genre) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 45% 50%)`;
}
