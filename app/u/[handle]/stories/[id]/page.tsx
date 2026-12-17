import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getStory } from "@/app/stories/data";
import { StoryViewer } from "@/app/stories/[id]/StoryViewer";

export const dynamic = "force-dynamic";

export default async function SharedStoryPage({ params }: { params: Promise<{ handle: string; id: string }> }) {
  const { handle, id } = await params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum)) notFound();
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle(handle);
  if (!profile || !(await canView(viewerId, profile.userId, "stories"))) notFound();
  const story = await getStory(profile.userId, idNum);
  if (!story) notFound();
  // The note is the owner's private annotation -- not sent to a viewer.
  return <StoryViewer story={{ ...story, user_note: null }} />;
}
