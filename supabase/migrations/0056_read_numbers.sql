-- Read numbers: which read of a book each library entry is (1st, 2nd, 3rd…),
-- so a reread shows as "#2" on its cover everywhere. Worked out from the
-- reader's own entries of the same book (book_key, migration 0044), oldest
-- first:
--   * "read, date unknown" imports first, then by finish date (start date
--     for one still being read), then by id;
--   * an entry marked reread with no earlier entry is at least #2 (the first
--     read happened before tracking);
--   * read_number_set overrides it by hand (a 4th read whose first three
--     were never logged), and the entries after it carry on counting from it;
--   * DNFs aren't a read and get no number.
-- Kept up to date by trigger whenever an entry is added, removed or its
-- title, author, dates, status or reread flag change.

alter table books add column if not exists read_number int;
alter table books add column if not exists read_number_set int check (read_number_set is null or read_number_set >= 1);

create or replace function recompute_read_numbers(p_user uuid, p_key text) returns void
language plpgsql as $$
declare
  r record;
  prev int := 0;
  n int;
begin
  for r in
    select book_id, reread, read_number, read_number_set, upper(coalesce(status, '')) = 'DNF' as dnf
    from books
    where user_id = p_user and book_key(title, author) = p_key
    order by (status = 'read' and date_finished is null) desc,
             coalesce(date_finished, date_started) asc nulls last,
             book_id
  loop
    if r.dnf then
      n := null;
    else
      n := coalesce(r.read_number_set, greatest(prev + 1, case when r.reread then 2 else 1 end));
      prev := n;
    end if;
    if r.read_number is distinct from n then
      update books set read_number = n where book_id = r.book_id;
    end if;
  end loop;
end
$$;

create or replace function books_read_numbers_trigger() returns trigger
language plpgsql as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform recompute_read_numbers(old.user_id, book_key(old.title, old.author));
  end if;
  if tg_op in ('INSERT', 'UPDATE')
     and (tg_op = 'INSERT' or book_key(old.title, old.author) <> book_key(new.title, new.author) or old.user_id <> new.user_id) then
    perform recompute_read_numbers(new.user_id, book_key(new.title, new.author));
  end if;
  return null;
end
$$;

-- Not on read_number itself, so the trigger's own writes don't re-fire it.
drop trigger if exists books_read_numbers on books;
create trigger books_read_numbers
  after insert or delete or update of title, author, date_started, date_finished, status, reread, read_number_set
  on books for each row execute function books_read_numbers_trigger();

-- Number everything there today.
do $$
declare
  g record;
begin
  for g in select distinct user_id, book_key(title, author) as k from books loop
    perform recompute_read_numbers(g.user_id, g.k);
  end loop;
end $$;
