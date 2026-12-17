import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getRankingsProps } from "@/app/rankings/data";
import { RankingsShell } from "@/app/rankings/RankingsShell";

export const dynamic = "force-dynamic";

export default async function SharedRankingsPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "rankings"))) notFound();
  return <RankingsShell {...await getRankingsProps(profile.userId)} />;
}
