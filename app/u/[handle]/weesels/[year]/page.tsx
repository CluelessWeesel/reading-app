import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { WeeselYearView } from "@/app/weesels/[year]/WeeselYearView";

export const dynamic = "force-dynamic";

export default async function SharedWeeselYearPage({ params }: { params: Promise<{ handle: string; year: string }> }) {
  const { handle, year: yearParam } = await params;
  const year = Number(yearParam);
  if (!Number.isInteger(year)) notFound();
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle(handle);
  if (!profile || !(await canView(viewerId, profile.userId, "weesels"))) notFound();
  return <WeeselYearView userId={profile.userId} year={year} readOnly />;
}
