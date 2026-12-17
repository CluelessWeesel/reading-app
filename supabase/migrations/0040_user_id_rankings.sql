-- Chunk 2b: rankings, tiers, ratings, their change logs, series rankings,
-- and gateway-graph placement get an owner. Same pattern as 0039: existing
-- rows go to the single admin, no default on user_id, and rows that point
-- at a book must belong to that book's owner (composite FK).

do $$
declare admins int;
begin
  select count(*) into admins from profiles where is_admin;
  if admins <> 1 then
    raise exception 'Expected exactly one admin profile to own existing data, found %', admins;
  end if;
end $$;

-- 1. Add, backfill, require.
alter table book_rankings          add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table book_ratings           add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table book_tiers             add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table tier_moves             add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table rank_changes           add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table score_changes          add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table series_rankings        add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table series_rank_changes    add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table book_graph_placement   add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table gateway_node_placement add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table gateway_node_photos    add column if not exists user_id uuid references auth.users(id) on delete cascade;

update book_rankings          set user_id = (select user_id from profiles where is_admin) where user_id is null;
update book_ratings           set user_id = (select user_id from profiles where is_admin) where user_id is null;
update book_tiers             set user_id = (select user_id from profiles where is_admin) where user_id is null;
update tier_moves             set user_id = (select user_id from profiles where is_admin) where user_id is null;
update rank_changes           set user_id = (select user_id from profiles where is_admin) where user_id is null;
update score_changes          set user_id = (select user_id from profiles where is_admin) where user_id is null;
update series_rankings        set user_id = (select user_id from profiles where is_admin) where user_id is null;
update series_rank_changes    set user_id = (select user_id from profiles where is_admin) where user_id is null;
update book_graph_placement   set user_id = (select user_id from profiles where is_admin) where user_id is null;
update gateway_node_placement set user_id = (select user_id from profiles where is_admin) where user_id is null;
update gateway_node_photos    set user_id = (select user_id from profiles where is_admin) where user_id is null;

alter table book_rankings          alter column user_id set not null;
alter table book_ratings           alter column user_id set not null;
alter table book_tiers             alter column user_id set not null;
alter table tier_moves             alter column user_id set not null;
alter table rank_changes           alter column user_id set not null;
alter table score_changes          alter column user_id set not null;
alter table series_rankings        alter column user_id set not null;
alter table series_rank_changes    alter column user_id set not null;
alter table book_graph_placement   alter column user_id set not null;
alter table gateway_node_placement alter column user_id set not null;
alter table gateway_node_photos    alter column user_id set not null;

-- 2. Ranks and keys become per-user. The rank uniques stay deferrable:
-- the reorder routes shift a block of ranks inside one transaction.
alter table book_rankings drop constraint book_rankings_list_id_rank_key;
alter table book_rankings add constraint book_rankings_user_list_rank_key
  unique (user_id, list_id, rank) deferrable initially deferred;

alter table series_rankings drop constraint series_rankings_list_name_rank_key;
alter table series_rankings add constraint series_rankings_user_list_rank_key
  unique (user_id, list_name, rank) deferrable initially deferred;
alter table series_rankings drop constraint series_rankings_list_name_series_key;
alter table series_rankings add constraint series_rankings_user_list_series_key unique (user_id, list_name, series);

alter table gateway_node_placement drop constraint gateway_node_placement_pkey;
alter table gateway_node_placement add constraint gateway_node_placement_pkey primary key (user_id, node_key);

alter table gateway_node_photos drop constraint gateway_node_photos_pkey;
alter table gateway_node_photos add constraint gateway_node_photos_pkey primary key (user_id, node_key);

-- 3. Same-owner guarantees for rows that point at a book.
alter table book_rankings drop constraint book_rankings_book_id_fkey;
alter table book_rankings add constraint book_rankings_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id);

alter table book_ratings drop constraint book_ratings_book_id_fkey;
alter table book_ratings add constraint book_ratings_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table book_tiers drop constraint book_tiers_book_id_fkey;
alter table book_tiers add constraint book_tiers_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table tier_moves drop constraint tier_moves_book_id_fkey;
alter table tier_moves add constraint tier_moves_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table rank_changes drop constraint rank_changes_book_id_fkey;
alter table rank_changes add constraint rank_changes_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table score_changes drop constraint score_changes_book_id_fkey;
alter table score_changes add constraint score_changes_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table book_graph_placement drop constraint book_graph_placement_book_id_fkey;
alter table book_graph_placement add constraint book_graph_placement_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

-- 4. Saving a book with a new series adds it to THAT book owner's series
-- list (previously one global list).
create or replace function public.add_series_ranking_row()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.series is not null and trim(new.series) <> '' then
    if not exists (
      select 1 from public.series_rankings
      where user_id = new.user_id
      and list_name = 'Series Manually Ranked (1+ Books)'
      and series = new.series
    ) then
      insert into public.series_rankings (user_id, list_name, rank, series, status_flag)
      select new.user_id,
             'Series Manually Ranked (1+ Books)',
             coalesce(max(rank), 0) + 1,
             new.series,
             'Not Complete'
      from public.series_rankings
      where user_id = new.user_id
      and list_name = 'Series Manually Ranked (1+ Books)';
    end if;
  end if;
  return new;
end;
$function$;

-- 5. Indexes for the new filters.
create index if not exists book_rankings_user_list_idx on book_rankings (user_id, list_id);
create index if not exists book_ratings_user_id_idx on book_ratings (user_id);
create index if not exists book_tiers_user_tier_idx on book_tiers (user_id, tier);
create index if not exists tier_moves_user_id_idx on tier_moves (user_id);
create index if not exists rank_changes_user_year_idx on rank_changes (user_id, year);
create index if not exists score_changes_user_year_idx on score_changes (user_id, year);
create index if not exists series_rankings_user_list_idx on series_rankings (user_id, list_name);
create index if not exists series_rank_changes_user_id_idx on series_rank_changes (user_id);
create index if not exists book_graph_placement_user_id_idx on book_graph_placement (user_id);
