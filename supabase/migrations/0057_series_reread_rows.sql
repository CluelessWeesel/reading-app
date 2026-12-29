-- Series rankings: a reread series gets its own row to rank ("ACOTAR" and
-- "ACOTAR — read #2"). Each entry of a book is that book's 1st, 2nd... tracked
-- read (its "pass"), oldest first in the same order as read numbers
-- (migration 0056); DNFs aren't reads. Row 1 is every book's first tracked
-- read -- so a series whose earlier reads were never logged (every entry a
-- reread) stays one ordinary row -- and row n is the books read an nth time.

alter table series_rankings add column if not exists read_number int not null default 1;
alter table series_rankings drop constraint if exists series_rankings_user_list_series_key;
alter table series_rankings add constraint series_rankings_user_list_series_read_key unique (user_id, list_name, series, read_number);

alter table series_rank_changes add column if not exists read_number int not null default 1;

create or replace function book_passes(p_user uuid)
returns table (book_id int, series text, status text, score numeric, pass int)
language sql stable as $$
  select b.book_id, b.series, b.status, b.score,
         row_number() over (
           partition by book_key(b.title, b.author)
           order by (b.status = 'read' and b.date_finished is null) desc,
                    coalesce(b.date_finished, b.date_started) asc nulls last,
                    b.book_id
         )::int
  from books b
  where b.user_id = p_user and upper(coalesce(b.status, '')) <> 'DNF'
$$;

-- Saving a book with a new series adds its first-read row, as before.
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
      and read_number = 1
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
