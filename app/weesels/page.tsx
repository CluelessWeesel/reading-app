import { requireUserId } from "@/lib/auth";
import { WeeselsOverview } from "./WeeselsOverview";

export const dynamic = "force-dynamic";

export default async function WeeselsPage() {
  return <WeeselsOverview userId={await requireUserId()} />;
}
