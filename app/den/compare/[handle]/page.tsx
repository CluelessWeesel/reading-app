import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser, requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getCompareData } from "../../compareData";
import { HeadToHead } from "./HeadToHead";
import { SharedShelf } from "./SharedShelf";

export const dynamic = "force-dynamic";

export default async function DenComparePage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const viewer = (await getCurrentUser())!;
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || profile.userId === viewerId || !(await canView(viewerId, profile.userId, "stats"))) notFound();

  const { me, them, overlap } = await getCompareData(viewer, profile);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 text-sm">
        <Link href="/den/compare" className="text-ink-warm-faint hover:text-ink-warm hover:underline">
          ← Everyone
        </Link>
      </div>
      <HeadToHead me={me} them={them} match={overlap.tasteMatch} />
      <SharedShelf overlap={overlap} them={them.name} handle={them.handle} theirTbrShared={overlap.myReadOnTheirTbr != null} />
    </div>
  );
}
