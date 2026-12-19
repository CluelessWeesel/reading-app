-- Recommendations: one reader suggests a book to another (anyone on The
-- Den's People list). It waits in the recipient's TBR tray until they add it
-- (a TBR entry, gateway = the sender) or pass on it. The sender is never told
-- which -- they only find out when the recipient starts or finishes the
-- book, via the activity feed's "recommended by" tag (accepted ones only).
create table if not exists recommendations (
  id bigserial primary key,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  -- The book as it was on the sender's shelf when sent; a copy, so it
  -- survives the sender later editing or deleting their own.
  book_key text not null,
  title text not null,
  author text,
  cover_url text,
  genre text,
  subgenre text,
  page_count integer,
  word_count numeric,
  -- The sender's stars, only if they chose to include them.
  score numeric(3, 1),
  note text,
  status text not null default 'pending',
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint recommendations_status check (status in ('pending', 'accepted', 'dismissed')),
  constraint recommendations_not_self check (from_user <> to_user),
  -- One recommendation per book per pair, whatever became of it -- so
  -- "already sent" never hints at what the recipient did.
  constraint recommendations_once unique (from_user, to_user, book_key)
);
create index if not exists recommendations_to_user on recommendations (to_user, status);
alter table recommendations enable row level security;
