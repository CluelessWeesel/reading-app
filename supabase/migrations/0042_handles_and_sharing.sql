-- Chunk 4a: each account gets a short handle for its public-to-members
-- address (/u/<handle>), and a per-section sharing switch. A section is
-- visible to every signed-in account when switched on (no row = off).

alter table profiles add column if not exists handle text;

-- Backfill: slug of the display name ("Ethan" -> "ethan"), with -2, -3...
-- appended on collision, in signup order.
do $$
declare
  r record;
  base text;
  candidate text;
  n int;
begin
  for r in select user_id, display_name from profiles where handle is null order by created_at loop
    base := trim(both '-' from regexp_replace(lower(r.display_name), '[^a-z0-9]+', '-', 'g'));
    if length(base) < 2 then base := 'reader'; end if;
    base := left(base, 30);
    candidate := base;
    n := 1;
    while exists (select 1 from profiles where handle = candidate) loop
      n := n + 1;
      candidate := left(base, 26) || '-' || n;
    end loop;
    update profiles set handle = candidate where user_id = r.user_id;
  end loop;
end $$;

alter table profiles alter column handle set not null;
alter table profiles add constraint profiles_handle_key unique (handle);
alter table profiles add constraint profiles_handle_format check (handle ~ '^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$');

create table if not exists profile_sharing (
  user_id uuid not null references auth.users(id) on delete cascade,
  section text not null,
  visible boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, section),
  constraint profile_sharing_section check (section in ('library', 'rankings', 'weesels', 'stats', 'tbr', 'tiers', 'stories'))
);
alter table profile_sharing enable row level security;
