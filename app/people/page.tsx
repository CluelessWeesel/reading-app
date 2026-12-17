import Link from "next/link";
import { pool } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { fraunces } from "../shared/fonts";
import { VIEWABLE_SECTIONS } from "../u/[handle]/sections";

export const dynamic = "force-dynamic";

type PersonRow = { handle: string; display_name: string; library_name: string | null; awards_name: string | null; sections: string[] };

// Everyone else with an account who has switched at least one section on.
async function getPeople(viewerId: string): Promise<PersonRow[]> {
  const { rows } = await pool.query<PersonRow>(
    `select p.handle, p.display_name,
            (select value from app_settings s where s.user_id = p.user_id and s.key = 'library_name') as library_name,
            (select value from app_settings s where s.user_id = p.user_id and s.key = 'awards_name') as awards_name,
            array_agg(ps.section order by ps.section) as sections
     from profiles p
     join profile_sharing ps on ps.user_id = p.user_id and ps.visible
     where p.user_id <> $1
     group by p.user_id, p.handle, p.display_name
     order by p.display_name asc`,
    [viewerId]
  );
  return rows;
}

export default async function PeoplePage() {
  const people = await getPeople(await requireUserId());

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <h1 className={`${fraunces.className} text-3xl font-semibold text-ink-warm sm:text-4xl`}>People</h1>
        <p className="mb-6 mt-1 text-sm text-ink-warm-faint">
          Libraries others have shared. Choose what you share from{" "}
          <Link href="/account" className="underline decoration-dotted underline-offset-4">
            your account
          </Link>
          .
        </p>
        {people.length === 0 ? (
          <p className="rounded-xl border border-gold bg-surface-1 p-6 text-center text-sm text-ink-warm-faint">
            Nobody has shared anything yet.
          </p>
        ) : (
          <div className="space-y-3">
            {people.map((p) => {
              const sections = VIEWABLE_SECTIONS.filter((s) => p.sections.includes(s.key));
              return (
                <div key={p.handle} className="rounded-xl border border-gold bg-surface-1 p-4">
                  <Link href={`/u/${p.handle}`} className={`${fraunces.className} text-lg font-semibold text-ink-warm hover:underline`}>
                    {p.library_name?.trim() || `${p.display_name}'s Library`}
                  </Link>
                  <p className="text-xs text-ink-warm-faint">{p.display_name}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {sections.map((s) => (
                      <Link
                        key={s.key}
                        href={`/u/${p.handle}/${s.key}`}
                        className="rounded-full border border-gold px-3 py-0.5 text-xs text-ink-warm-muted no-underline hover:text-ink-warm hover:no-underline"
                      >
                        {s.key === "weesels" ? p.awards_name?.trim() || "Book Awards" : s.label}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
