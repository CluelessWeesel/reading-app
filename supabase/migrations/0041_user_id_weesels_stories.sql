-- Chunk 2c: Weesels (awards, sealed years, amendments, ceremony progress,
-- watchlist), prompt answers, generated stories and Rambler reviews get an
-- owner. Same pattern as 0039/0040. The shared config they point at
-- (weesel_categories, prompts) stays shared until chunk 3 gives each
-- account its own copy.

do $$
declare admins int;
begin
  select count(*) into admins from profiles where is_admin;
  if admins <> 1 then
    raise exception 'Expected exactly one admin profile to own existing data, found %', admins;
  end if;
end $$;

-- 1. Add, backfill, require.
alter table weesels                  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table weesel_years             add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table weesel_amendments        add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table weesel_ceremony_progress add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table weesel_watchlist         add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table prompt_answers           add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table generated_stories        add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table rambler_reviews          add column if not exists user_id uuid references auth.users(id) on delete cascade;

update weesels                  set user_id = (select user_id from profiles where is_admin) where user_id is null;
update weesel_years             set user_id = (select user_id from profiles where is_admin) where user_id is null;
update weesel_amendments        set user_id = (select user_id from profiles where is_admin) where user_id is null;
update weesel_ceremony_progress set user_id = (select user_id from profiles where is_admin) where user_id is null;
update weesel_watchlist         set user_id = (select user_id from profiles where is_admin) where user_id is null;
update prompt_answers           set user_id = (select user_id from profiles where is_admin) where user_id is null;
update generated_stories        set user_id = (select user_id from profiles where is_admin) where user_id is null;
update rambler_reviews          set user_id = (select user_id from profiles where is_admin) where user_id is null;

alter table weesels                  alter column user_id set not null;
alter table weesel_years             alter column user_id set not null;
alter table weesel_amendments        alter column user_id set not null;
alter table weesel_ceremony_progress alter column user_id set not null;
alter table weesel_watchlist         alter column user_id set not null;
alter table prompt_answers           alter column user_id set not null;
alter table generated_stories        alter column user_id set not null;
alter table rambler_reviews          alter column user_id set not null;

-- 2. Keys become per-user. weesel_amendments' year FK has to follow
-- weesel_years' new key, so drop it first and re-add it composite.
alter table weesel_amendments drop constraint weesel_amendments_year_fkey;
alter table weesel_years drop constraint weesel_years_pkey;
alter table weesel_years add constraint weesel_years_pkey primary key (user_id, year);
alter table weesel_amendments add constraint weesel_amendments_year_fkey
  foreign key (user_id, year) references weesel_years (user_id, year);

alter table weesel_ceremony_progress drop constraint weesel_ceremony_progress_pkey;
alter table weesel_ceremony_progress add constraint weesel_ceremony_progress_pkey primary key (user_id, year, category_id);

alter table weesels drop constraint weesels_year_category_nominee_key;
alter table weesels add constraint weesels_user_year_category_nominee_key unique (user_id, year, category, nominee);

alter table generated_stories drop constraint generated_stories_story_type_period_key;
alter table generated_stories add constraint generated_stories_user_type_period_key unique (user_id, story_type, period);

alter table rambler_reviews drop constraint rambler_reviews_review_subject_category_key;
alter table rambler_reviews add constraint rambler_reviews_user_subject_category_key unique (user_id, review_subject, category);

-- 3. Same-owner guarantees for rows that point at a book (weesels.book_id
-- is null for older nominees with no linked book; those aren't checked).
alter table weesels drop constraint weesels_book_id_fkey;
alter table weesels add constraint weesels_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id);

alter table weesel_watchlist drop constraint weesel_watchlist_book_id_fkey;
alter table weesel_watchlist add constraint weesel_watchlist_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table prompt_answers drop constraint prompt_answers_book_id_fkey;
alter table prompt_answers add constraint prompt_answers_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

-- 4. Indexes for the new filters.
create index if not exists weesels_user_year_idx on weesels (user_id, year);
create index if not exists weesel_amendments_user_id_idx on weesel_amendments (user_id);
create index if not exists weesel_watchlist_user_id_idx on weesel_watchlist (user_id);
create index if not exists prompt_answers_user_id_idx on prompt_answers (user_id);
