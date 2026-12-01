-- RLS isolation + account_growth values, against the seed (supabase/seed.sql).
-- Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- ===================== User A =====================
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.accounts), 9, 'A sees 9 accounts');
select is((select count(*)::int from public.account_growth), 9, 'A sees 9 rows in account_growth');
select is(
  (select count(*)::int from public.account_growth where account_id::text like 'b%'),
  0, 'account_growth exposes none of B''s accounts to A');
select is(
  (select count(*)::int from public.accounts where id = 'b0000000-0000-0000-0000-000000000001'),
  0, 'A gets 0 rows when selecting B''s account by id');
select is(
  (select count(*)::int from public.daily_stats where account_id = 'b0000000-0000-0000-0000-000000000001'),
  0, 'A gets 0 stats of B''s account');

-- Expected growth values
select is((select pct from public.account_growth where username = 'a_growth'), 6.54, 'positive: a_growth pct = +6.54');
select is((select delta from public.account_growth where username = 'a_growth'), 70, 'positive: a_growth delta = +70');
select is((select pct from public.account_growth where username = 'a_decline'), -4.99, 'negative: a_decline pct = -4.99');
select results_eq(
  $$ select delta, pct from public.account_growth where username = 'a_flat' $$,
  $$ values (0, 0.00::numeric) $$,
  'zero: a_flat delta 0, pct 0');
select ok(
  (select pct is null and delta = 50 from public.account_growth where username = 'a_zero_ref'),
  'ref = 0: a_zero_ref pct null, delta 50');
select results_eq(
  $$ select span_days, ref_date from public.account_growth where username = 'a_gap_j7' $$,
  $$ values (8, current_date - 8) $$,
  'missing J-7: reference falls back to J-8 (span 8)');
select ok(
  (select latest_date is null and latest_followers is null and ref_date is null and delta is null
          and pct is null and span_days is null and is_stale is null
     from public.account_growth where username = 'a_no_stats'),
  'no stats: account present, every metric null');
select ok(
  (select latest_followers = 300 and ref_date is null and delta is null and pct is null
     from public.account_growth where username = 'a_single'),
  'single stat: latest set, no reference');
select ok(
  (select latest_followers = 165 and ref_date is null and delta is null and pct is null
     from public.account_growth where username = 'a_young'),
  'history < 7 days: no reference');
select ok(
  (select is_stale and latest_date = current_date - 5 and pct = 10.00 and span_days = 7
     from public.account_growth where username = 'a_stale'),
  'stale: flagged, reference computed relative to latest_date');
select is(
  (select count(*)::int from public.account_growth where is_stale),
  1, 'only a_stale is stale');

-- ===================== User B =====================
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.account_growth), 2, 'B sees 2 rows in account_growth');
select is(
  (select count(*)::int from public.account_growth where account_id::text like 'a%'),
  0, 'account_growth exposes none of A''s accounts to B');

-- ===================== User C (no accounts) =====================
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.account_growth), 0, 'C (no accounts) sees 0 rows');

-- ===================== anon =====================
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok('select * from public.accounts', '42501', null, 'anon: accounts permission denied');
select throws_ok('select * from public.daily_stats', '42501', null, 'anon: daily_stats permission denied');
select throws_ok('select * from public.account_growth', '42501', null, 'anon: account_growth permission denied');

-- ===================== authenticated is read-only =====================
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.accounts (user_id, username) values ('aaaaaaaa-0000-0000-0000-000000000001', 'x') $$,
  '42501', null, 'authenticated cannot insert');

select * from finish();
rollback;
