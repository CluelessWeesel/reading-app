import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getRankingsProps } from "./data";
import { RankingsShell } from "./RankingsShell";

export const dynamic = "force-dynamic";

export default async function RankingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <RankingsShell {...await getRankingsProps(user.id)} canLockSeriesTree={user.isAdmin} />;
}
