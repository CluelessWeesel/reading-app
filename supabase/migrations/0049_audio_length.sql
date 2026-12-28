-- Audiobook length, so progress can be logged as a time ("up to 3h 2m")
-- instead of a percent worked out by hand. Optional: blank keeps logging
-- by percent. Carried from a TBR entry to the book when it's started.
alter table books add column if not exists audio_minutes int check (audio_minutes > 0);
alter table tbr add column if not exists audio_minutes int check (audio_minutes > 0);

-- Per book on the log page: an audiobook with a length logs by time unless
-- the reader flipped that book to percent.
alter table current_books add column if not exists log_by_percent boolean not null default false;
