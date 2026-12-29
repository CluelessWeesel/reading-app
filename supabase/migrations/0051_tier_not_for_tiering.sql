-- A book a reader will never tier (kept in Holding, where they can still
-- see it) but that shouldn't count toward the board's size: tier shares
-- are taken of the books on the board, so a permanent Holding book would
-- otherwise leave a slot open forever. Cleared automatically if the book
-- is ever placed into a tier.
alter table book_tiers add column if not exists not_for_tiering boolean not null default false;
