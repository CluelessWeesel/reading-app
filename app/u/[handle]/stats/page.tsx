import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getStatsData } from "@/app/stats/getStatsData";
import { StatsView } from "@/app/stats/StatsView";

export const dynamic = "force-dynamic";

export default async function SharedStatsPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "stats"))) notFound();
  const data = await getStatsData(profile.userId);
  return (
    <StatsView
      dailyRows={data.dailyRows}
      formatDailyRows={data.formatDailyRows}
      books={data.books}
      goals={data.goals}
      seriesParents={data.seriesParents}
      allGenres={data.allGenres}
      tbrEntries={data.tbrEntries}
      appSettings={data.appSettings}
      today={data.today}
      currentYear={data.currentYear}
      years={data.years}
    />
  );
}
