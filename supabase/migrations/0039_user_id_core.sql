-- Chunk 2a: the core reading tables get an owner. Every existing row belongs
-- to the site owner -- the single admin profile (created in chunk 1) -- so
-- refuse to run unless there's exactly one, rather than guess.
--
-- user_id has no default on purpose: an insert path that forgets to set it
-- fails loudly instead of quietly creating ownerless rows.
--
-- Child rows (current_books, daily_reading, book_narrators, and gateway
-- links) get composite foreign keys to books(book_id, user_id), so the
-- database itself guarantees they belong to the same user as the book they
-- point at -- a code slip can't attach one person's log to another's book.

do $$
declare admins int;
begin
  select count(*) into admins from profiles where is_admin;
  if admins <> 1 then
    raise exception 'Expected exactly one admin profile to own existing data, found %', admins;
  end if;
end $$;

-- 1. Add, backfill, require.
alter table books          add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table tbr            add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table current_books  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table daily_reading  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table book_narrators add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table reading_goals  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table app_settings   add column if not exists user_id uuid references auth.users(id) on delete cascade;

update books          set user_id = (select user_id from profiles where is_admin) where user_id is null;
update tbr            set user_id = (select user_id from profiles where is_admin) where user_id is null;
update current_books  set user_id = (select user_id from profiles where is_admin) where user_id is null;
update daily_reading  set user_id = (select user_id from profiles where is_admin) where user_id is null;
update book_narrators set user_id = (select user_id from profiles where is_admin) where user_id is null;
update reading_goals  set user_id = (select user_id from profiles where is_admin) where user_id is null;
update app_settings   set user_id = (select user_id from profiles where is_admin) where user_id is null;

alter table books          alter column user_id set not null;
alter table tbr            alter column user_id set not null;
alter table current_books  alter column user_id set not null;
alter table daily_reading  alter column user_id set not null;
alter table book_narrators alter column user_id set not null;
alter table reading_goals  alter column user_id set not null;
alter table app_settings   alter column user_id set not null;

-- 2. Keys that were global become per-user.
alter table tbr drop constraint tbr_title_key;
alter table tbr add constraint tbr_user_title_key unique (user_id, title);

alter table reading_goals drop constraint reading_goals_pkey;
alter table reading_goals add constraint reading_goals_pkey primary key (user_id, year);

alter table app_settings drop constraint app_settings_pkey;
alter table app_settings add constraint app_settings_pkey primary key (user_id, key);

-- 3. Same-owner guarantees for rows that point at a book.
alter table books add constraint books_book_id_user_id_key unique (book_id, user_id);

alter table current_books drop constraint current_books_book_id_fkey;
alter table current_books add constraint current_books_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table daily_reading drop constraint daily_reading_book_id_fkey;
alter table daily_reading add constraint daily_reading_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

alter table book_narrators drop constraint book_narrators_book_id_fkey;
alter table book_narrators add constraint book_narrators_book_owner_fkey
  foreign key (book_id, user_id) references books (book_id, user_id) on delete cascade;

-- A gateway must be one of your own books. On delete only the link is
-- cleared (Postgres 15+ column list), never the row's user_id.
alter table books drop constraint books_gateway_book_id_fkey;
alter table books add constraint books_gateway_book_owner_fkey
  foreign key (gateway_book_id, user_id) references books (book_id, user_id) on delete set null (gateway_book_id);

alter table tbr drop constraint tbr_gateway_book_id_fkey;
alter table tbr add constraint tbr_gateway_book_owner_fkey
  foreign key (gateway_book_id, user_id) references books (book_id, user_id) on delete set null (gateway_book_id);

-- 4. Every query now filters on user_id.
create index if not exists books_user_id_idx on books (user_id);
create index if not exists tbr_user_id_idx on tbr (user_id);
create index if not exists current_books_user_id_idx on current_books (user_id);
create index if not exists daily_reading_user_date_idx on daily_reading (user_id, date);
create index if not exists book_narrators_user_id_idx on book_narrators (user_id);
