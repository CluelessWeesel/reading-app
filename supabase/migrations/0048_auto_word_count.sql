-- Automatic word counts: a reader who doesn't track words gets them estimated
-- from pages, 300-330 words a page. Per reader via app_settings 'auto_words'
-- ('true'/'false'); unset means on for everyone but admins (who type real
-- counts). The forms fill it live; this trigger covers every write path.

create or replace function auto_words_on(uid uuid) returns boolean
language sql stable as $$
  select coalesce(
    (select value = 'true' from app_settings where user_id = uid and key = 'auto_words'),
    not coalesce((select is_admin from profiles where user_id = uid), false)
  )
$$;

create or replace function fill_word_count_from_pages() returns trigger
language plpgsql as $$
begin
  if new.word_count is null and new.page_count is not null and new.page_count > 0 and auto_words_on(new.user_id) then
    new.word_count := new.page_count * (300 + floor(random() * 31))::int;
  end if;
  return new;
end
$$;

drop trigger if exists books_fill_word_count on books;
create trigger books_fill_word_count before insert or update of page_count, word_count on books
  for each row execute function fill_word_count_from_pages();

drop trigger if exists tbr_fill_word_count on tbr;
create trigger tbr_fill_word_count before insert or update of page_count, word_count on tbr
  for each row execute function fill_word_count_from_pages();
