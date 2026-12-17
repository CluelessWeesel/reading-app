import { requireUserId } from "@/lib/auth";
import { getStatsData } from "./getStatsData";
import { StatsView } from "./StatsView";

export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const data = await getStatsData(await requireUserId());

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
