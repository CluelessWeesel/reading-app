-- Real accounts (Supabase Auth) replace the shared passcode. Open sign-up is
-- switched off in Supabase; every account is created server-side by
-- app/api/auth/signup after checking an invite code (or, later, an approved
-- access request).

create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_display_name_not_blank check (length(trim(display_name)) > 0)
);
alter table profiles enable row level security;

create table if not exists invite_codes (
  code text primary key,
  created_by uuid references auth.users(id) on delete set null,
  note text,
  -- null = unlimited uses
  max_uses integer,
  uses integer not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint invite_codes_code_format check (code ~ '^[A-Z0-9-]{4,40}$'),
  constraint invite_codes_max_uses_positive check (max_uses is null or max_uses > 0),
  constraint invite_codes_uses_within_max check (max_uses is null or uses <= max_uses)
);
alter table invite_codes enable row level security;

create table if not exists invite_code_uses (
  code text not null references invite_codes(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (code, user_id)
);
alter table invite_code_uses enable row level security;

create table if not exists access_requests (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  note text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint access_requests_status check (status in ('pending', 'approved', 'declined')),
  constraint access_requests_name_not_blank check (length(trim(name)) > 0),
  constraint access_requests_email_not_blank check (length(trim(email)) > 0)
);
alter table access_requests enable row level security;
create index if not exists access_requests_status_idx on access_requests (status, created_at desc);
