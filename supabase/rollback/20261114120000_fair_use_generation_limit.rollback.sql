-- ROLLBACK for migration 20261114120000_fair_use_generation_limit.sql.
-- Not a migration: `supabase db push` reads only supabase/migrations, so this file
-- is never applied automatically. To roll back, copy it into a new, later-dated
-- migration in supabase/migrations, commit it and `db push` it with an explicit
-- --project-ref, so the repo keeps matching the database.
--
-- Restores the reserve_ai_generation body from
-- 20261020140000_ai_generation_settlement.sql: Weekly 125 attempts per 7 days,
-- Monthly 500 per 30 days. `create or replace` keeps the signature and grants.
--
-- Side effect: attempt history is kept, so anyone above 125 attempts in the last
-- 7 days (Weekly) or 500 in the last 30 days (Monthly) is blocked at once until
-- older attempts leave the window. After a few days on fair use, a fix forward
-- is usually better than this rollback.
--
-- Tested 2026-12-09 on the local database inside a rolled-back transaction:
-- applies cleanly; authenticated may execute, anon may not.

create or replace function public.reserve_ai_generation(subscription_plan text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  requesting_user_id uuid := auth.uid();
  requested_limit integer;
  requested_window interval;
  active_lease_expires_at timestamptz;
  attempts_in_window bigint;
  retry_at timestamptz;
  generated_lease_id uuid;
  generated_lease_expires_at timestamptz;
begin
  if requesting_user_id is null then
    raise exception 'An authenticated user is required.' using errcode = '42501';
  end if;

  -- Same limits and windows as claim_ai_generation_attempt_with_availability.
  case subscription_plan
    when 'weekly' then
      requested_limit := 125;
      requested_window := interval '7 days';
    when 'monthly' then
      requested_limit := 500;
      requested_window := interval '30 days';
    else
      raise exception 'Unsupported subscription plan.' using errcode = '22023';
  end case;

  -- The lock key is shared with begin_ai_generation and release_ai_generation_lease.
  perform pg_advisory_xact_lock(hashtextextended(requesting_user_id::text, 0));

  select expires_at into active_lease_expires_at
  from public.ai_generation_leases
  where user_id = requesting_user_id;

  if active_lease_expires_at > clock_timestamp() then
    return jsonb_build_object(
      'status', 'generation_in_progress',
      'retryAt', active_lease_expires_at
    );
  end if;

  select count(*) into attempts_in_window
  from public.ai_generation_attempts
  where user_id = requesting_user_id
    and attempted_at > now() - requested_window;

  -- At most one lease is active, and a settlement adds at most one attempt, so a
  -- user below the limit here can never finish above it.
  if attempts_in_window >= requested_limit then
    select attempted_at + requested_window into retry_at
    from public.ai_generation_attempts
    where user_id = requesting_user_id
      and attempted_at > now() - requested_window
    order by attempted_at desc
    offset requested_limit - 1 limit 1;

    return jsonb_build_object('status', 'usage_limit', 'retryAt', retry_at);
  end if;

  generated_lease_id := gen_random_uuid();
  generated_lease_expires_at := clock_timestamp() + interval '60 seconds';

  insert into public.ai_generation_leases (user_id, lease_id, expires_at)
  values (
    requesting_user_id,
    generated_lease_id,
    generated_lease_expires_at
  )
  on conflict (user_id) do update
  set lease_id = excluded.lease_id,
      expires_at = excluded.expires_at;

  return jsonb_build_object(
    'status', 'allowed',
    'retryAt', null,
    'leaseId', generated_lease_id,
    'expiresAt', generated_lease_expires_at
  );
end;
$$;
