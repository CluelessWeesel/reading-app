import { requireUserId } from "@/lib/auth";
import { getRankingsProps } from "./data";
import { RankingsShell } from "./RankingsShell";

export const dynamic = "force-dynamic";

export default async function RankingsPage() {
  return <RankingsShell {...await getRankingsProps(await requireUserId())} />;
}
