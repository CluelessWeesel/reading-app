import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMasterCovers, getMissingCovers } from "@/lib/masterCovers";
import { getFillInGroups, getFillInOptions } from "@/lib/adminFillIn";
import { CoversView } from "./CoversView";

export const dynamic = "force-dynamic";

export default async function AdminCoversPage() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) notFound();

  const [{ groups, withoutAuthor }, masters, fillIn, options] = await Promise.all([
    getMissingCovers(),
    getMasterCovers(),
    getFillInGroups(),
    getFillInOptions(),
  ]);

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <CoversView missing={groups} withoutAuthor={withoutAuthor} masters={masters} fillIn={fillIn} options={options} />
      </div>
    </div>
  );
}
