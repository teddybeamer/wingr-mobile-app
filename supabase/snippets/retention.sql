-- D1, D7 and D30 retention from data WiNGR already keeps to run the service.
--
-- Read-only. Run it in the Supabase SQL editor (production or staging). It needs
-- no analytics SDK in the app, no device identifier and no new data: the cohort
-- is the anonymous account, which the app creates on first launch, and a user
-- counts as active on a day when they got at least one AI result: a settled
-- generation in ai_generation_attempts, or the free onboarding preview in
-- onboarding_ai_reply_claims. The preview is not in ai_generation_attempts
-- since 1.1 (finalize_onboarding_device_trial_v2), and onboarding_device_trials
-- is no use here: its rows are deleted within about 15 minutes.
--
-- Limits, by design:
--   * Opening the app without generating anything is not counted as active.
--     WiNGR has a hard paywall, so for non-subscribers there is little to do
--     after the free preview. Subscription retention and churn are in RevenueCat.
--   * Reinstalling creates a new anonymous account, so it counts as a new install.
--   * Deleted accounts are removed with their history, as the privacy policy says.
--   * Days are UTC calendar days. Day N is the Nth calendar day after the
--     install (or first-use) day, and a cohort only counts towards Day N once
--     Day N is over.
--
-- Results are only shown as aggregates (counts and percentages per week);
-- do not export per-user rows.

-- 1. Install cohorts: of the people who installed in a week, how many used
--    WiNGR's AI again 1, 7 and 30 days later.
with params as (
  select date '2026-12-01' as from_day,  -- first install day to include
         (now() at time zone 'UTC')::date as today
),
cohort as (
  select u.id as user_id, (u.created_at at time zone 'UTC')::date as day0
  from auth.users u, params p
  where (u.created_at at time zone 'UTC')::date >= p.from_day
),
activity as (
  select user_id, (attempted_at at time zone 'UTC')::date as day
  from public.ai_generation_attempts
  union
  select user_id, (claimed_at at time zone 'UTC')::date
  from public.onboarding_ai_reply_claims
),
per_user as (
  select c.user_id,
         c.day0,
         coalesce(bool_or(a.day = c.day0), false) as d0,
         coalesce(bool_or(a.day = c.day0 + 1), false) as d1,
         coalesce(bool_or(a.day = c.day0 + 7), false) as d7,
         coalesce(bool_or(a.day = c.day0 + 30), false) as d30
  from cohort c
  left join activity a on a.user_id = c.user_id
  group by c.user_id, c.day0
)
select date_trunc('week', day0)::date as install_week,
       count(*) as installs,
       round(100.0 * count(*) filter (where d0) / nullif(count(*), 0), 1)
         as used_ai_day0_pct,
       round(100.0 * count(*) filter (where d1 and day0 + 1 < p.today)
             / nullif(count(*) filter (where day0 + 1 < p.today), 0), 1)
         as d1_pct,
       round(100.0 * count(*) filter (where d7 and day0 + 7 < p.today)
             / nullif(count(*) filter (where day0 + 7 < p.today), 0), 1)
         as d7_pct,
       round(100.0 * count(*) filter (where d30 and day0 + 30 < p.today)
             / nullif(count(*) filter (where day0 + 30 < p.today), 0), 1)
         as d30_pct
from per_user, params p
group by 1
order by 1;

-- 2. Active-user cohorts: the same, counted from the day someone first got an
--    AI result. This is the retention of people who actually used WiNGR.
with params as (
  select date '2026-12-01' as from_day,
         (now() at time zone 'UTC')::date as today
),
activity as (
  select user_id, (attempted_at at time zone 'UTC')::date as day
  from public.ai_generation_attempts
  union
  select user_id, (claimed_at at time zone 'UTC')::date
  from public.onboarding_ai_reply_claims
),
first_use as (
  select user_id, min(day) as day0
  from activity
  group by user_id
),
per_user as (
  select f.user_id,
         f.day0,
         bool_or(a.day = f.day0 + 1) as d1,
         bool_or(a.day = f.day0 + 7) as d7,
         bool_or(a.day = f.day0 + 30) as d30
  from first_use f
  join activity a on a.user_id = f.user_id
  where f.day0 >= (select from_day from params)
  group by f.user_id, f.day0
)
select date_trunc('week', day0)::date as first_use_week,
       count(*) as new_active_users,
       round(100.0 * count(*) filter (where d1 and day0 + 1 < p.today)
             / nullif(count(*) filter (where day0 + 1 < p.today), 0), 1)
         as d1_pct,
       round(100.0 * count(*) filter (where d7 and day0 + 7 < p.today)
             / nullif(count(*) filter (where day0 + 7 < p.today), 0), 1)
         as d7_pct,
       round(100.0 * count(*) filter (where d30 and day0 + 30 < p.today)
             / nullif(count(*) filter (where day0 + 30 < p.today), 0), 1)
         as d30_pct
from per_user, params p
group by 1
order by 1;
