-- P2: 7-day growth per account.
-- security_invoker = true: the view runs with the caller's privileges, so the RLS policies
-- on accounts/daily_stats apply. Without it, the view would run as its owner (postgres)
-- and leak every user's rows.
--
-- Rules (never interpolate, never invent data):
--   latest    = most recent stat of the account
--   reference = most recent stat with date in [latest_date - 10, latest_date - 7]
--   delta     = latest_followers - ref_followers            (null without reference)
--   pct       = round(delta * 100 / ref_followers, 2)        (null without reference or if ref = 0)
--   span_days = latest_date - ref_date                       (null without reference)
--   is_stale  = latest_date < current_date - 2               (null without stats)

create view public.account_growth
with (security_invoker = true)
as
select
  a.id                                    as account_id,
  a.username,
  l.date                                  as latest_date,
  l.followers                             as latest_followers,
  r.date                                  as ref_date,
  r.followers                             as ref_followers,
  l.followers - r.followers               as delta,
  case
    when r.followers > 0
      then round((l.followers - r.followers) * 100.0 / r.followers, 2)
  end                                     as pct,
  l.date - r.date                         as span_days,
  l.date < current_date - 2               as is_stale
from public.accounts a
left join lateral (
  select s.date, s.followers
  from public.daily_stats s
  where s.account_id = a.id
  order by s.date desc
  limit 1
) l on true
left join lateral (
  select s.date, s.followers
  from public.daily_stats s
  where s.account_id = a.id
    and s.date between l.date - 10 and l.date - 7
  order by s.date desc
  limit 1
) r on true;

revoke all on public.account_growth from anon, authenticated, public;
grant select on public.account_growth to authenticated;
