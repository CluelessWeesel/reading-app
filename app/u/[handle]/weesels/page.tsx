import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { WeeselsOverview } from "@/app/weesels/WeeselsOverview";

export const dynamic = "force-dynamic";

export default async function SharedWeeselsPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "weesels"))) notFound();
  return <WeeselsOverview userId={profile.userId} readOnly />;
}
