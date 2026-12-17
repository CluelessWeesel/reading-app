import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getLibraryData } from "@/app/library/data";
import { LibraryView } from "@/app/library/LibraryView";

export const dynamic = "force-dynamic";

export default async function SharedLibraryPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "library"))) notFound();

  const { books, allGenres, allSubgenres } = await getLibraryData(profile.userId);
  return <LibraryView books={books} allGenres={allGenres} allSubgenres={allSubgenres} />;
}
