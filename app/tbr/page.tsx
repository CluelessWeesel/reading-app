import { requireUserId } from "@/lib/auth";
import { getDefaultView } from "@/lib/defaultViews";
import { getReceived } from "@/lib/recommendations";
import { getTbrProps } from "./data";
import { RecommendedTray } from "./RecommendedTray";
import { TbrView } from "./TbrView";

export const dynamic = "force-dynamic";

export default async function TbrPage() {
  const userId = await requireUserId();
  const [props, received, initialView] = await Promise.all([getTbrProps(userId), getReceived(userId), getDefaultView(userId, "tbr")]);
  const pending = received.filter((r) => r.status === "pending");
  // Keyed on the entry count: TbrView keeps its list in state, so adding a
  // recommendation (a new entry) remounts it with the fresh list.
  return <TbrView key={props.entries.length} {...props} initialView={initialView} tray={pending.length > 0 ? <RecommendedTray recs={pending} /> : null} />;
}
