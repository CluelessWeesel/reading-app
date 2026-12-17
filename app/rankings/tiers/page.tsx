import { requireUserId } from "@/lib/auth";
import { getTierProps } from "./data";
import { TierBoardShell } from "./TierBoardShell";

export const dynamic = "force-dynamic";

export default async function TiersPage() {
  return <TierBoardShell {...await getTierProps(await requireUserId())} />;
}
