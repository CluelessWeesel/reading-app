import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getDefaultView } from "@/lib/defaultViews";
import { canView, getProfileByHandle } from "@/lib/sharing";
import { getLibraryData } from "@/app/library/data";
import { LibraryView } from "@/app/library/LibraryView";

export const dynamic = "force-dynamic";

export default async function SharedLibraryPage({ params }: { params: Promise<{ handle: string }> }) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile || !(await canView(viewerId, profile.userId, "library"))) notFound();

  const [{ books, allGenres, allSubgenres }, initialView] = await Promise.all([
    getLibraryData(profile.userId),
    getDefaultView(viewerId, "library"),
  ]);
  // Private writing never reaches a viewer's browser: a review only if its
  // owner shared it, old notes never -- in the owner's own "how others see
  // you" preview too, so it stays faithful.
  const visible = books.map((b) => ({ ...b, review: b.review_shared ? b.review : null, legacy_notes: null }));
  return <LibraryView books={visible} allGenres={allGenres} allSubgenres={allSubgenres} initialView={initialView} />;
}
