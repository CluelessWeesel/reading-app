// One fixed colour per genre, used by every multi-colour genre chart (Home's
// genre diet, Compare's genre & era, The Den) -- so Fantasy is the same
// purple wherever it appears and two charts can be compared at a glance,
// instead of colours being handed out by rank within each chart. Mid-tones
// chosen to read on both the light and dark themes.
// Spread round the wheel with the most-read genres (Fantasy, Sci-Fi,
// Classic, Politics, History, Memoir) furthest apart, so a typical genre
// diet isn't all red, blue and brown.
const GENRE_COLORS: Record<string, string> = {
  Fantasy: "#2f7d4e", // forest green
  "Sci-Fi": "#1f8aa6", // sea blue
  Classic: "#7b4fc0", // violet
  "Politics & Society": "#d4573c", // vermilion
  History: "#d6a11c", // ochre
  "Memoir & Biography": "#d46a9f", // rose
  Dystopia: "#5b6678", // slate
  Philosophy: "#3f56c9", // cobalt
  "Literary Fiction": "#9c5a3c", // chestnut
  "Narrative Non-Fiction": "#8bab3a", // olive
  "Science & Society": "#5fbf9f", // mint
  Religion: "#a3946a", // khaki
  "Horror & Thriller": "#8f2333", // wine
  "Psychology & Self": "#e8873a", // orange
  "Historical Fiction": "#c9a66b", // sand
  "True Crime": "#4a4fae",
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
