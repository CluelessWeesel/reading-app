import { WidgetCard } from "./WidgetCard";
import { NewVoicesList } from "./NewVoicesList";
import type { NewVoicesWindow, SeasonWindow } from "../seasonMath";

const ICON = (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
    <circle cx="10" cy="7" r="3" stroke="currentColor" strokeWidth="1.4" />
    <path d="M4.5 16.5a5.5 5.5 0 0 1 11 0 M15.5 3.5v3 M14 5h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

// Authors read for the first time in the last 1/3/6 months, against the
// same stretch 1-3 years ago. Toggles live in the NewVoicesList leaf.
export function NewVoicesWidget({ byWindow }: { byWindow: Record<SeasonWindow, NewVoicesWindow | null> | null }) {
  if (!byWindow) return null;
  return (
    <WidgetCard title="New voices" accent="blue" icon={ICON} compact>
      <NewVoicesList byWindow={byWindow} />
    </WidgetCard>
  );
}

NewVoicesWidget.size = "compact" as const;
