-- book_narrators (what /narrators and each narrator's page read) was only
-- kept in step with books.narrator by the book-edit route, so a narrator
-- that arrived any other way -- starting a book, imports, admin Fill in
-- books, or the shared-details auto-fill (migration 0054) -- never showed
-- up there. Now the database does it on every write, with the same rules
-- the book-edit route used (its resolveNarrators is gone): split on commas, trim, skip "Full
-- cast", re-derive the book's whole link set each time.

create or replace function narrator_names(raw text) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct trim(n)), '{}')
  from unnest(string_to_array(coalesce(raw, ''), ',')) n
  where trim(n) <> ''
    and regexp_replace(regexp_replace(lower(trim(n)), '[.,]', '', 'g'), '\s+', ' ', 'g') <> 'full cast'
$$;

create or replace function sync_book_narrators() returns trigger
language plpgsql as $$
declare
  names text[] := narrator_names(new.narrator);
begin
  delete from book_narrators where book_id = new.book_id and user_id = new.user_id;
  if cardinality(names) = 0 then return null; end if;
  insert into narrators (name) select unnest(names) on conflict (name) do nothing;
  insert into book_narrators (user_id, book_id, narrator_id)
    select new.user_id, new.book_id, n.id from narrators n where n.name = any(names)
    on conflict do nothing;
  return null;
end
$$;

-- On any real change to the narrator, not "update of narrator": that only
-- fires when a statement names the column, and the auto-fill sets it from
-- inside a trigger.
drop trigger if exists books_sync_narrators on books;
drop trigger if exists books_sync_narrators_insert on books;
create trigger books_sync_narrators_insert after insert on books
  for each row when (nullif(trim(new.narrator), '') is not null) execute function sync_book_narrators();
drop trigger if exists books_sync_narrators_update on books;
create trigger books_sync_narrators_update after update on books
  for each row when (old.narrator is distinct from new.narrator) execute function sync_book_narrators();

-- Link every book whose narrator never got linked.
insert into narrators (name)
select distinct unnest(narrator_names(b.narrator)) from books b where nullif(trim(b.narrator), '') is not null
on conflict (name) do nothing;

insert into book_narrators (user_id, book_id, narrator_id)
select b.user_id, b.book_id, n.id
from books b
cross join lateral unnest(narrator_names(b.narrator)) nm
join narrators n on n.name = nm
where nullif(trim(b.narrator), '') is not null
on conflict do nothing;
