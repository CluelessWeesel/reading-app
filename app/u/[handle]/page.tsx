import Link from "next/link";
import { notFound } from "next/navigation";
import { getProfileByHandle, getSharedSections } from "@/lib/sharing";
import { getNames } from "@/lib/names";
import { VIEWABLE_SECTIONS } from "./sections";

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const profile = await getProfileByHandle((await params).handle);
  if (!profile) notFound();
  const [shared, names] = await Promise.all([
    getSharedSections(profile.userId),
    getNames({ id: profile.userId, displayName: profile.displayName }),
  ]);
  const sections = VIEWABLE_SECTIONS.filter((s) => shared.has(s.key));

  return (
    <div className="min-h-full flex-1 px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-xl text-center">
        {sections.length === 0 ? (
          <p className="text-sm text-ink-warm-muted">{profile.displayName} hasn&apos;t shared anything yet.</p>
        ) : (
          <>
            <p className="mb-4 text-sm text-ink-warm-muted">{profile.displayName} shares:</p>
            <div className="flex flex-wrap justify-center gap-2">
              {sections.map((s) => (
                <Link
                  key={s.key}
                  href={`/u/${profile.handle}/${s.key}`}
                  className="rounded-full border border-gold bg-surface-1 px-4 py-2 text-sm text-ink-warm no-underline hover:no-underline"
                >
                  {s.key === "weesels" ? names.awardsName : s.label}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
