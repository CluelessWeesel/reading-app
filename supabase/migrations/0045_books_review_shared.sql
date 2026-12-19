-- Reviews are private unless the reader ticks "Share this review" (in the
-- finish flow or Edit book). A shared review shows in The Den's activity
-- feed and opens a read-only book page from their shared Library.
alter table books add column if not exists review_shared boolean not null default false;
