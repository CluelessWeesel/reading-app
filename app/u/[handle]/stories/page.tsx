import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getStories } from "@/app/stories/data";
import { StoriesSection } from "@/app/stories/StoriesSection";

export const dynamic = "force-dynamic";

export default async function SharedStoriesPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "stories"))) notFound();
  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <StoriesSection stories={await getStories(profile.userId)} readOnly />
      </div>
    </div>
  );
}
