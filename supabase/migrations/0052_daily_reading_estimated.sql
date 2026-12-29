-- Daily pages filled in for history that was never logged (books imported
-- with only start/finish dates: each book's pages spread evenly over the
-- days it was read). They count towards page totals, pace and year
-- comparisons, but never towards habit stats -- streaks, the last 14
-- nights, the weekday fingerprint, the metronome -- which would otherwise
-- show an unbroken, perfectly even run. Tagged so they can be told apart
-- (or removed) without touching real logs.
alter table daily_reading add column if not exists estimated boolean not null default false;
