import type { ShareableSection } from "@/lib/sharing";

// Sections with a read-only /u/<handle>/<section> page, in tab order.
export const VIEWABLE_SECTIONS: { key: ShareableSection; label: string }[] = [
  { key: "library", label: "Library" },
  { key: "rankings", label: "Rankings" },
  { key: "weesels", label: "Awards" },
  { key: "stats", label: "Stats" },
  { key: "tbr", label: "TBR" },
  { key: "tiers", label: "Tiers" },
  { key: "stories", label: "Stories" },
];
