-- The Den's activity feed places each event on a day: starts and finishes
-- already have date_started/date_finished, but marking a book DNF only
-- flipped its status. dnf_on records the day it happened. Older DNFs stay
-- null (they predate this) and simply don't appear in the feed.
alter table books add column if not exists dnf_on date;

-- Stamped by the database so every way of marking a book DNF (the DNF
-- button, typing it into the edit form) records it. The DNF route passes
-- the reader's own local date; anything else falls back to current_date.
-- Leaving DNF clears it.
create or replace function books_stamp_dnf_on() returns trigger language plpgsql as $$
begin
  if upper(coalesce(new.status, '')) = 'DNF' then
    if tg_op = 'INSERT' or upper(coalesce(old.status, '')) <> 'DNF' then
      new.dnf_on := coalesce(new.dnf_on, current_date);
    end if;
  else
    new.dnf_on := null;
  end if;
  return new;
end $$;

drop trigger if exists books_stamp_dnf_on on books;
create trigger books_stamp_dnf_on before insert or update of status, dnf_on on books
  for each row execute function books_stamp_dnf_on();
