import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { StoryViewer } from "./StoryViewer";
import { getStory } from "../data";

export const dynamic = "force-dynamic";

export default async function StoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum)) notFound();

  const story = await getStory(await requireUserId(), idNum);
  if (!story) notFound();

  return <StoryViewer story={story} />;
}
