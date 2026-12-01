-- Local demo data. Runs on `npx supabase db reset` (as postgres, bypassing RLS).
-- Dates are relative to current_date so every edge case stays valid whenever you reset.
-- Demo password for all users: DemoPass123!   (local only, never reuse)

-- Users ----------------------------------------------------------------------
-- Inserted directly into auth.users + auth.identities: no service-role key is needed,
-- and it runs inside `db reset`. Token columns must be '' (not NULL) for GoTrue to log in.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(),
  '', '', '', ''
from (values
  ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'usera@demo.test'),
  ('bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'userb@demo.test'),
  ('cccccccc-0000-0000-0000-000000000001'::uuid, 'userc@demo.test')  -- no accounts: empty state
) as u(id, email);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from auth.users u
where u.email in ('usera@demo.test', 'userb@demo.test', 'userc@demo.test');

-- Accounts -------------------------------------------------------------------
insert into public.accounts (id, user_id, username) values
  -- User A: one account per edge case
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_growth'),     -- positive growth
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_decline'),    -- negative growth
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_flat'),       -- zero growth
  ('a0000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_no_stats'),   -- no stats at all
  ('a0000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_single'),     -- only 1 stat
  ('a0000000-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_gap_j7'),     -- J-7 missing, reference at J-8
  ('a0000000-0000-0000-0000-000000000007', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_young'),      -- history < 7 days
  ('a0000000-0000-0000-0000-000000000008', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_zero_ref'),   -- reference followers = 0
  ('a0000000-0000-0000-0000-000000000009', 'aaaaaaaa-0000-0000-0000-000000000001', 'a_stale'),      -- latest stat 5 days old
  -- User B: must never be visible to A
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'b_private_one'),
  ('b0000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'b_private_two');

-- Daily stats ----------------------------------------------------------------
-- d = days ago (0 = today)

-- a_growth: 1000 -> 1140 over 14 days (+10/day). 7d: 1070 -> 1140 = +70, +6.54%
insert into public.daily_stats (account_id, date, followers, posts)
select 'a0000000-0000-0000-0000-000000000001', current_date - d, 1140 - 10 * d, 50 - d / 3
from generate_series(0, 14) d;

-- a_decline: 2000 + 15/day back in time. 7d: 2105 -> 2000 = -105, -4.99%
insert into public.daily_stats (account_id, date, followers, posts)
select 'a0000000-0000-0000-0000-000000000002', current_date - d, 2000 + 15 * d, 80
from generate_series(0, 14) d;

-- a_flat: constant 500. 7d: 0, 0%
insert into public.daily_stats (account_id, date, followers, posts)
select 'a0000000-0000-0000-0000-000000000003', current_date - d, 500, 12
from generate_series(0, 14) d;

-- a_no_stats: intentionally nothing.

-- a_single: one row today, so no reference.
insert into public.daily_stats (account_id, date, followers, posts) values
  ('a0000000-0000-0000-0000-000000000005', current_date, 300, 4);

-- a_gap_j7: every day 0..12 except J-7. Reference must fall back to J-8 (span 8 days).
-- 7d: 900 (J-8) -> 980 = +80, +8.89%, span 8
insert into public.daily_stats (account_id, date, followers, posts)
select 'a0000000-0000-0000-0000-000000000006', current_date - d, 980 - 10 * d, 20
from generate_series(0, 12) d
where d <> 7;

-- a_young: only 4 days of history (J-3..J-0). No reference in [J-10, J-7].
insert into public.daily_stats (account_id, date, followers, posts)
select 'a0000000-0000-0000-0000-000000000007', current_date - d, 150 + 5 * (3 - d), 3
from generate_series(0, 3) d;

-- a_zero_ref: brand-new account at 0 on J-7, 50 today. delta +50, pct null (division by 0).
insert into public.daily_stats (account_id, date, followers, posts) values
  ('a0000000-0000-0000-0000-000000000008', current_date - 7, 0, 0),
  ('a0000000-0000-0000-0000-000000000008', current_date - 3, 20, 1),
  ('a0000000-0000-0000-0000-000000000008', current_date,     50, 2);

-- a_stale: last stat 5 days ago (> 2 days). Reference relative to latest: J-12 -> J-5.
-- 7d: 700 -> 770 = +70, +10%, is_stale = true
insert into public.daily_stats (account_id, date, followers, posts)
select 'a0000000-0000-0000-0000-000000000009', current_date - d, 770 - 10 * (d - 5), 30
from generate_series(5, 15) d;

-- User B accounts
insert into public.daily_stats (account_id, date, followers, posts)
select 'b0000000-0000-0000-0000-000000000001', current_date - d, 10000 + 100 * (14 - d), 200
from generate_series(0, 14) d;

insert into public.daily_stats (account_id, date, followers, posts)
select 'b0000000-0000-0000-0000-000000000002', current_date - d, 42, 1
from generate_series(0, 14) d;
