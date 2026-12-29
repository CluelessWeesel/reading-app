-- Hiding a series from one of a reader's series lists: the row stays (so
-- nothing re-adds it) but drops out of the ranked list and its totals.
alter table series_rankings add column if not exists hidden boolean not null default false;

-- The family tree (series -> parent_series) is shared by every reader. Any
-- reader can add or change a link; the admin can lock one so only they can
-- change it. Every link that exists now is locked. Who set a link and when
-- is kept for the admin's review list of unlocked links.
alter table series add column if not exists locked boolean not null default false;
alter table series add column if not exists set_by uuid references auth.users (id) on delete set null;
alter table series add column if not exists set_at timestamptz;
update series set locked = true where parent_series is not null;
