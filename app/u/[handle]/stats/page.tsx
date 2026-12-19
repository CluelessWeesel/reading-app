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
  const [data, tbrVisible] = await Promise.all([getStatsData(profile.userId), canView(viewerId, profile.userId, "tbr")]);
  return (
    <StatsView
      dailyRows={data.dailyRows}
      formatDailyRows={data.formatDailyRows}
      // Stats only check whether a review exists ("The Ghost" record), so
      // the text itself stays on the server.
      books={data.books.map((b) => ({ ...b, review: b.review?.trim() ? "(private)" : null }))}
      goals={data.goals}
      seriesParents={data.seriesParents}
      allGenres={data.allGenres}
      // TBR titles feed one record; they only travel if the TBR is shared too.
      tbrEntries={tbrVisible ? data.tbrEntries : []}
      appSettings={data.appSettings}
      today={data.today}
      currentYear={data.currentYear}
      years={data.years}
    />
  );
}
