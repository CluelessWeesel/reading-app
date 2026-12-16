-- Approving an access request issues a single-use invite code for that
-- person; keep the link so /admin can show (and re-copy) it later.
alter table access_requests
  add column if not exists invite_code text references invite_codes(code) on delete set null;
