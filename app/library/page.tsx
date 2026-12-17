import { requireUserId } from "@/lib/auth";
import { getLibraryData } from "./data";
import { LibraryView } from "./LibraryView";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const { books, allGenres, allSubgenres } = await getLibraryData(await requireUserId());
  return <LibraryView books={books} allGenres={allGenres} allSubgenres={allSubgenres} />;
}
