import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getDefaultView } from "@/lib/defaultViews";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getTbrProps } from "@/app/tbr/data";
import { TbrView } from "@/app/tbr/TbrView";

export const dynamic = "force-dynamic";

export default async function SharedTbrPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "tbr"))) notFound();

  const [props, initialView] = await Promise.all([getTbrProps(profile.userId), getDefaultView(viewerId, "tbr")]);
  // Predictions are the owner's sealed calls -- not hidden in the view, but
  // not sent to a viewer's browser at all.
  const entries = props.entries.map((e) => ({ ...e, predicted_score: null, predicted_margin: null, predicted_at: null }));
  return <TbrView {...props} entries={entries} resolvedPredictions={[]} initialView={initialView} />;
}
