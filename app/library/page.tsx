import { requireUserId } from "@/lib/auth";
import { getDefaultView } from "@/lib/defaultViews";
import { getLibraryData } from "./data";
import { LibraryView } from "./LibraryView";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const userId = await requireUserId();
  const [{ books, allGenres, allSubgenres }, initialView] = await Promise.all([getLibraryData(userId), getDefaultView(userId, "library")]);
  return <LibraryView books={books} allGenres={allGenres} allSubgenres={allSubgenres} initialView={initialView} />;
}
