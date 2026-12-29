-- A book added without a subgenre (a new start, a TBR entry, an import)
-- takes the one other readers' copies of the same book already have
-- (matched by book_key, migration 0044): the admin's choice first, else the
-- most common -- only from copies in the same genre, and if the new copy has
-- no genre either, it takes that too. Only fills blanks on insert, so anyone
-- can still change their own afterwards.
create or replace function shared_subgenre_for(p_title text, p_author text, p_genre text, out genre text, out subgenre text)
language sql stable as $$
  select c.genre, c.subgenre
  from (
    select b.genre, b.subgenre, b.user_id from books b where book_key(b.title, b.author) = book_key(p_title, p_author)
    union all
    select t.genre, t.subgenre, t.user_id from tbr t where book_key(t.title, t.author) = book_key(p_title, p_author)
  ) c
  left join profiles p on p.user_id = c.user_id
  where nullif(trim(c.subgenre), '') is not null and (p_genre is null or c.genre = p_genre)
  group by c.genre, c.subgenre
  order by bool_or(coalesce(p.is_admin, false)) desc, count(*) desc, c.subgenre
  limit 1
$$;

create or replace function fill_subgenre_from_shared() returns trigger
language plpgsql as $$
declare
  shared record;
begin
  if nullif(trim(new.subgenre), '') is null and nullif(trim(new.author), '') is not null then
    select * into shared from shared_subgenre_for(new.title, new.author, new.genre);
    if shared.subgenre is not null then
      new.subgenre := shared.subgenre;
      if new.genre is null then new.genre := shared.genre; end if;
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists books_fill_subgenre on books;
create trigger books_fill_subgenre before insert on books for each row execute function fill_subgenre_from_shared();
drop trigger if exists tbr_fill_subgenre on tbr;
create trigger tbr_fill_subgenre before insert on tbr for each row execute function fill_subgenre_from_shared();

-- Fill the copies that are blank today.
update books b set subgenre = x.subgenre, genre = coalesce(b.genre, x.genre)
from (
  select b2.book_id, s.genre, s.subgenre
  from books b2 cross join lateral shared_subgenre_for(b2.title, b2.author, b2.genre) s
  where nullif(trim(b2.subgenre), '') is null and nullif(trim(b2.author), '') is not null and s.subgenre is not null
) x
where b.book_id = x.book_id;

update tbr t set subgenre = x.subgenre, genre = coalesce(t.genre, x.genre)
from (
  select t2.id, s.genre, s.subgenre
  from tbr t2 cross join lateral shared_subgenre_for(t2.title, t2.author, t2.genre) s
  where nullif(trim(t2.subgenre), '') is null and nullif(trim(t2.author), '') is not null and s.subgenre is not null
) x
where t.id = x.id;
