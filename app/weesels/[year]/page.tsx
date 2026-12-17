import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { WeeselYearView } from "./WeeselYearView";

export const dynamic = "force-dynamic";

export default async function WeeselYearPage({ params }: { params: Promise<{ year: string }> }) {
  const year = Number((await params).year);
  if (!Number.isInteger(year)) notFound();
  return <WeeselYearView userId={await requireUserId()} year={year} />;
}
