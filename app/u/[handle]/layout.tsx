import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getNames } from "@/lib/names";
import { getProfileByHandle, getSharedSections } from "@/lib/sharing";
import { fraunces } from "@/app/shared/fonts";
import { NamesProvider } from "@/app/shared/NamesContext";
import { ReadOnlyProvider } from "@/app/shared/ReadOnlyContext";
import { ProfileTabs } from "./ProfileTabs";
import { VIEWABLE_SECTIONS } from "./sections";

// Frame for viewing another reader's shared sections: their library name,
// tabs for only what they've shared, and read-only mode for everything
// inside. Each section page still checks canView itself before loading data.
export default async function ProfileLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ handle: string }>;
}) {
  const viewerId = await requireUserId();
  const profile = await getProfileByHandle((await params).handle);
  if (!profile) notFound();

  const [names, shared] = await Promise.all([
    getNames({ id: profile.userId, displayName: profile.displayName }),
    getSharedSections(profile.userId),
  ]);
  const tabs = VIEWABLE_SECTIONS.filter((s) => shared.has(s.key)).map((s) => ({
    ...s,
    label: s.key === "weesels" ? names.awardsName : s.label,
  }));

  return (
    <NamesProvider names={names}>
      <ReadOnlyProvider basePath={`/u/${profile.handle}`}>
        <div className="border-b border-gold bg-surface-1 px-4 py-3 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
            <p className={`${fraunces.className} text-lg font-semibold text-ink-warm`}>{names.libraryName}</p>
            <span className="rounded-full border border-gold px-2 py-0.5 text-[10px] uppercase tracking-wide text-ink-warm-faint">
              {viewerId === profile.userId ? "How others see you" : `${profile.displayName} · read-only`}
            </span>
            <ProfileTabs handle={profile.handle} tabs={tabs} />
          </div>
        </div>
        {children}
      </ReadOnlyProvider>
    </NamesProvider>
  );
}
