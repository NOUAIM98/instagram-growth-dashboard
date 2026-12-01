-- P1: core schema + RLS.
-- Model: a user owns Instagram accounts; each account has at most one stat row per day.

create table public.accounts (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users (id) on delete cascade,
  username text not null,
  constraint accounts_user_username_key unique (user_id, username)
);

create table public.daily_stats (
  account_id uuid    not null references public.accounts (id) on delete cascade,
  date       date    not null,
  followers  integer not null check (followers >= 0),
  posts      integer not null check (posts >= 0),
  primary key (account_id, date)
);

-- unique(user_id, username) already indexes user_id (leading column) for the RLS lookup;
-- the daily_stats PK (account_id, date) covers both the FK and "latest stat" lookups.

-- RLS ------------------------------------------------------------------------
alter table public.accounts    enable row level security;
alter table public.daily_stats enable row level security;

-- Least privilege: the app only reads. anon gets nothing at all.
revoke all on table public.accounts, public.daily_stats from anon, authenticated;
grant select on table public.accounts, public.daily_stats to authenticated;

-- (select auth.uid()) is evaluated once per statement (initPlan), not per row.
create policy "accounts: owner can read"
  on public.accounts for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "daily_stats: owner of account can read"
  on public.daily_stats for select
  to authenticated
  using (
    exists (
      select 1
      from public.accounts a
      where a.id = daily_stats.account_id
        and a.user_id = (select auth.uid())
    )
  );
