-- Shared book details, the way covers already work: a blank field on any
-- copy of a book takes the value other readers' copies of the same book
-- (book_key, migration 0044) already have. That covers genre, subgenre and
-- page count on books and TBR, plus series, series number, year released
-- and narrator on books (TBR has no such columns). Only blanks are ever
-- filled, so whatever someone has entered stays theirs to change.
--
-- It keeps going, not one-off: a copy added later starts filled (BEFORE
-- INSERT), and when someone fills a field in on their copy, everyone
-- else's blank copies of that book pick it up (AFTER INSERT/UPDATE).
--
-- Which value wins: the admin's, then the most common, then alphabetical.
-- Subgenre only comes from copies in the same genre, series number only from
-- copies in the same series, and narrator only from audio copies onto an
-- audio copy. Replaces migration 0053's subgenre-only trigger.

drop trigger if exists books_fill_subgenre on books;
drop trigger if exists tbr_fill_subgenre on tbr;
drop function if exists fill_subgenre_from_shared();

create index if not exists books_book_key_idx on books (book_key(title, author));
create index if not exists tbr_book_key_idx on tbr (book_key(title, author));

-- The value of one column across every copy of book k, optionally only
-- copies where cond_col = cond_val. TBR copies count only for columns TBR has.
create or replace function shared_value(k text, col text, include_tbr boolean, cond_col text default null, cond_val text default null)
returns text language plpgsql stable as $$
declare
  result text;
  cond text := case when cond_col is null then '' else format(' and %I::text = %L', cond_col, cond_val) end;
begin
  if cond_col is not null and cond_val is null then return null; end if;
  execute format(
    $q$select c.v from (
         select b.%1$I::text as v, b.user_id from books b where book_key(b.title, b.author) = %2$L %3$s
         %4$s
       ) c
       left join profiles p on p.user_id = c.user_id
       where nullif(trim(c.v), '') is not null
       group by c.v
       order by bool_or(coalesce(p.is_admin, false)) desc, count(*) desc, c.v
       limit 1$q$,
    col, k, cond,
    case when include_tbr
      then format('union all select t.%1$I::text, t.user_id from tbr t where book_key(t.title, t.author) = %2$L %3$s', col, k, cond)
      else '' end
  ) into result;
  return result;
end
$$;

-- Fills the blanks on a copy being added, or on a copy being refreshed by
-- spread_to_shared() below (which sets libriden.fill_shared). An ordinary
-- edit never refills, so clearing a field on purpose sticks.
create or replace function fill_from_shared() returns trigger
language plpgsql as $$
declare
  k text;
begin
  if not (tg_op = 'INSERT' or current_setting('libriden.fill_shared', true) = 'on') then return new; end if;
  -- A bare title is too loose to match on.
  if nullif(trim(new.author), '') is null or nullif(trim(new.title), '') is null then return new; end if;
  k := book_key(new.title, new.author);

  if nullif(trim(new.genre), '') is null then new.genre := coalesce(shared_value(k, 'genre', true), new.genre); end if;
  if nullif(trim(new.subgenre), '') is null then
    new.subgenre := coalesce(shared_value(k, 'subgenre', true, 'genre', nullif(trim(new.genre), '')), new.subgenre);
  end if;
  if new.page_count is null then new.page_count := shared_value(k, 'page_count', true)::int; end if;

  if tg_table_name = 'books' then
    if nullif(trim(new.series), '') is null then
      new.series := coalesce(shared_value(k, 'series', false), new.series);
    end if;
    if new.series_number is null then
      new.series_number := shared_value(k, 'series_number', false, 'series', nullif(trim(new.series), ''))::numeric;
    end if;
    if new.year_released is null then new.year_released := shared_value(k, 'year_released', false)::int; end if;
    if nullif(trim(new.narrator), '') is null and new.format_type = 'audio' then
      new.narrator := coalesce(shared_value(k, 'narrator', false, 'format_type', 'audio'), new.narrator);
    end if;
  end if;
  return new;
end
$$;

-- After a copy is added or edited, refresh every other copy of that book
-- that still has a blank, so they pick up what this one now has. Setting
-- page_count/series to themselves also wakes the word-count and series-list
-- triggers, which only fire on those columns.
create or replace function spread_to_shared() returns trigger
language plpgsql as $$
declare
  k text;
  -- This copy's own id, so it isn't refreshed with itself (NEW only has
  -- the id column of its own table).
  self_book int;
  self_tbr bigint;
begin
  if current_setting('libriden.fill_shared', true) = 'on' then return null; end if;
  if nullif(trim(new.author), '') is null or nullif(trim(new.title), '') is null then return null; end if;
  k := book_key(new.title, new.author);
  if tg_table_name = 'books' then self_book := new.book_id; else self_tbr := new.id; end if;
  perform set_config('libriden.fill_shared', 'on', true);

  update books b set page_count = b.page_count, series = b.series
  where book_key(b.title, b.author) = k
    and b.book_id is distinct from self_book
    and (nullif(trim(b.genre), '') is null or nullif(trim(b.subgenre), '') is null or b.page_count is null
         or nullif(trim(b.series), '') is null or b.series_number is null or b.year_released is null
         or (nullif(trim(b.narrator), '') is null and b.format_type = 'audio'));

  update tbr t set page_count = t.page_count
  where book_key(t.title, t.author) = k
    and t.id is distinct from self_tbr
    and (nullif(trim(t.genre), '') is null or nullif(trim(t.subgenre), '') is null or t.page_count is null);

  perform set_config('libriden.fill_shared', '', true);
  return null;
end
$$;

drop trigger if exists books_fill_shared on books;
create trigger books_fill_shared before insert or update on books for each row execute function fill_from_shared();
drop trigger if exists tbr_fill_shared on tbr;
create trigger tbr_fill_shared before insert or update on tbr for each row execute function fill_from_shared();

drop trigger if exists books_spread_shared on books;
create trigger books_spread_shared after insert or update of title, author, genre, subgenre, page_count, series, series_number, year_released, narrator, format_type
  on books for each row execute function spread_to_shared();
drop trigger if exists tbr_spread_shared on tbr;
create trigger tbr_spread_shared after insert or update of title, author, genre, subgenre, page_count
  on tbr for each row execute function spread_to_shared();

-- Fill every copy that's blank today.
select set_config('libriden.fill_shared', 'on', false);
update books b set page_count = b.page_count, series = b.series
where nullif(trim(b.author), '') is not null
  and (nullif(trim(b.genre), '') is null or nullif(trim(b.subgenre), '') is null or b.page_count is null
       or nullif(trim(b.series), '') is null or b.series_number is null or b.year_released is null
       or (nullif(trim(b.narrator), '') is null and b.format_type = 'audio'));
update tbr t set page_count = t.page_count
where nullif(trim(t.author), '') is not null
  and (nullif(trim(t.genre), '') is null or nullif(trim(t.subgenre), '') is null or t.page_count is null);
select set_config('libriden.fill_shared', '', false);
