import { requireUserId } from "@/lib/auth";
import { getTbrProps } from "./data";
import { TbrView } from "./TbrView";

export const dynamic = "force-dynamic";

export default async function TbrPage() {
  return <TbrView {...await getTbrProps(await requireUserId())} />;
}
