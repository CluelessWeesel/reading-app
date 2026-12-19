-- Master covers: an admin-set default cover per book, for readers who will
-- never add covers themselves. Setting one fills only empty covers (anyone's
-- own choice is kept), and books added later start with it -- ahead of any
-- other account's cover (lib/sharedCover.ts).

-- "The same book" across accounts, in SQL: the title lowercased, a trailing
-- "(Series, #1)" dropped, a leading "the" optional, punctuation ignored,
-- plus the author lowercased. Must match bookKey() in app/den/overlapMath.ts.
create or replace function book_key(title text, author text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(lower(title), '\s*\([^)]*\)\s*$', ''), '^the\s+', ''), '[^a-z0-9]+', '', 'g')
         || '|' || lower(trim(coalesce(author, '')))
$$;

create table if not exists master_covers (
  book_key text primary key,
  -- As first set, for display; matching goes by book_key.
  title text not null,
  author text not null,
  cover_url text not null,
  updated_at timestamptz not null default now()
);
alter table master_covers enable row level security;

-- Seed from the admin's own shelf and TBR, which are real covers chosen by
-- hand. A book with several copies (rereads) takes its newest.
insert into master_covers (book_key, title, author, cover_url)
select distinct on (book_key(c.title, c.author)) book_key(c.title, c.author), c.title, c.author, c.cover_url
from (
  select b.title, b.author, b.cover_url, 1 as pref, b.book_id as n
  from books b join profiles p on p.user_id = b.user_id and p.is_admin
  where b.cover_url is not null and nullif(trim(b.author), '') is not null
  union all
  select t.title, t.author, t.cover_url, 0, t.id
  from tbr t join profiles p on p.user_id = t.user_id and p.is_admin
  where t.cover_url is not null and nullif(trim(t.author), '') is not null
) c
order by book_key(c.title, c.author), c.pref desc, c.n desc
on conflict (book_key) do nothing;
