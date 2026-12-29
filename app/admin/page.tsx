import { notFound } from "next/navigation";
import { pool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { AdminView, type AccessRequestRow, type InviteCodeRow } from "./AdminView";
import { SeriesLinksReview, type UnlockedSeriesLink } from "./SeriesLinksReview";

export default async function AdminPage() {
  const user = await getCurrentUser();
  // notFound rather than a "forbidden" page -- non-admins needn't know it exists.
  if (!user?.isAdmin) notFound();

  const [{ rows: codes }, { rows: requests }, { rows: unlockedLinks }] = await Promise.all([
    pool.query<InviteCodeRow>(
      `select c.code, c.note, c.max_uses, c.uses, c.active,
              to_char(c.expires_at, 'YYYY-MM-DD') as expires_on,
              coalesce(c.expires_at < now(), false) as expired,
              to_char(c.created_at, 'YYYY-MM-DD') as created_on,
              coalesce(
                json_agg(json_build_object('name', p.display_name, 'used_on', to_char(u.used_at, 'YYYY-MM-DD')) order by u.used_at)
                  filter (where u.user_id is not null),
                '[]'
              ) as used_by
       from invite_codes c
       left join invite_code_uses u on u.code = c.code
       left join profiles p on p.user_id = u.user_id
       group by c.code
       order by c.created_at desc`
    ),
    pool.query<AccessRequestRow>(
      `select id::int as id, name, email, note, status, invite_code,
              to_char(created_at, 'YYYY-MM-DD') as created_on
       from access_requests
       order by (status = 'pending') desc, created_at desc`
    ),
    pool.query<UnlockedSeriesLink>(
      `select s.series, s.parent_series as parent, p.display_name as set_by, to_char(s.set_at, 'YYYY-MM-DD') as set_on
       from series s
       left join profiles p on p.user_id = s.set_by
       where not s.locked and coalesce(trim(s.parent_series), '') <> ''
       order by s.set_at desc nulls last, s.series`
    ),
  ]);

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <AdminView codes={codes} requests={requests} />
        <div className="mt-8">
          <SeriesLinksReview links={unlockedLinks} />
        </div>
      </div>
    </div>
  );
}
