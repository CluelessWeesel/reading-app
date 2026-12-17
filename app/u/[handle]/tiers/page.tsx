import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getTierProps } from "@/app/rankings/tiers/data";
import { TierBoardShell } from "@/app/rankings/tiers/TierBoardShell";

export const dynamic = "force-dynamic";

export default async function SharedTiersPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "tiers"))) notFound();
  return <TierBoardShell {...await getTierProps(profile.userId)} />;
}
