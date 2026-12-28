// Which view (Cards or List) each list page opens in, per reader -- app_settings
// 'default_view_<page>' ('card' | 'list'), chosen on the Account page. The
// on-page toggle still switches for the visit without changing it. Unset
// pages open the way they always have.
export type ViewChoice = "card" | "list";

export const VIEW_PAGES = [
  { page: "library", label: "Library", fallback: "card" },
  { page: "tbr", label: "TBR", fallback: "list" },
  { page: "authors", label: "Authors", fallback: "card" },
  { page: "narrators", label: "Narrators", fallback: "card" },
] as const satisfies readonly { page: string; label: string; fallback: ViewChoice }[];

export type ViewPage = (typeof VIEW_PAGES)[number]["page"];
export type DefaultViews = Record<ViewPage, ViewChoice>;

export function viewSettingKey(page: ViewPage): string {
  return `default_view_${page}`;
}
