-- STAGING ONLY. Apply after 20261130_phone_otp_atomic.sql. IPs are stored only
-- as keyed HMACs; do not log or store raw client addresses for this flow.

create table if not exists public.phone_otp_ip_limits (
  ip_hash text primary key check (ip_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0)
);

create table if not exists public.phone_otp_global_limits (
  limit_day date primary key,
  sent_count integer not null default 0 check (sent_count >= 0)
);

create index if not exists phone_otp_codes_created_at_idx
  on public.phone_otp_codes(created_at);
create index if not exists phone_otp_ip_limits_window_idx
  on public.phone_otp_ip_limits(window_started_at);

alter table public.phone_otp_ip_limits enable row level security;
alter table public.phone_otp_global_limits enable row level security;
revoke all on public.phone_otp_ip_limits from public, anon, authenticated;
revoke all on public.phone_otp_global_limits from public, anon, authenticated;

-- Reassert explicit NULL guards even if the earlier OTP draft was applied before
-- its source was hardened. `IS DISTINCT FROM` prevents a NULL hash from verifying.
create or replace function public.portal_issue_otp(p_phone text, p_hash text)
returns boolean language plpgsql security definer set search_path=public, pg_temp as $$
declare issued integer; failed integer;
begin
  if p_phone is null or p_hash is null
     or p_phone !~ '^\+1[0-9]{10}$' or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('portal-otp:' || p_phone, 0));
  select count(*), coalesce(sum(attempts),0) into issued,failed from public.phone_otp_codes
    where phone_e164=p_phone and created_at > now() - interval '10 minutes';
  if issued >= 3 or failed >= 5 then return false; end if;
  if random() < 0.01 then
    delete from public.phone_otp_codes where created_at < now() - interval '1 day';
  end if;
  update public.phone_otp_codes set verified_at=now() where phone_e164=p_phone and verified_at is null;
  insert into public.phone_otp_codes(phone_e164,code_hash,expires_at,attempts)
    values(p_phone,p_hash,now()+interval '10 minutes',0);
  return true;
end; $$;

create or replace function public.portal_verify_otp(p_phone text, p_hash text)
returns boolean language plpgsql security definer set search_path=public, pg_temp as $$
declare challenge public.phone_otp_codes%rowtype; failed integer;
begin
  if p_phone is null or p_hash is null
     or p_phone !~ '^\+1[0-9]{10}$' or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('portal-otp:' || p_phone, 0));
  select coalesce(sum(attempts),0) into failed from public.phone_otp_codes
    where phone_e164=p_phone and created_at > now() - interval '10 minutes';
  if failed >= 5 then return false; end if;
  select * into challenge from public.phone_otp_codes
    where phone_e164=p_phone and verified_at is null and expires_at>now()
    order by created_at desc limit 1 for update;
  if not found then return false; end if;
  update public.phone_otp_codes set attempts=attempts+1 where id=challenge.id;
  if challenge.code_hash is distinct from p_hash then return false; end if;
  update public.phone_otp_codes set verified_at=now() where id=challenge.id;
  return true;
end; $$;

create or replace function public.portal_reserve_otp_ip(p_ip_hash text)
returns boolean language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_attempts integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('portal-otp-ip:' || p_ip_hash, 0));
  insert into public.phone_otp_ip_limits as current_limit(ip_hash, window_started_at, attempts)
    values(p_ip_hash, now(), 1)
  on conflict(ip_hash) do update set
    attempts = case
      when current_limit.window_started_at <= now() - interval '1 hour' then 1
      else current_limit.attempts + 1
    end,
    window_started_at = case
      when current_limit.window_started_at <= now() - interval '1 hour' then now()
      else current_limit.window_started_at
    end
  returning attempts into v_attempts;

  if random() < 0.01 then
    delete from public.phone_otp_ip_limits where window_started_at < now() - interval '30 days';
  end if;
  return v_attempts <= 20;
end; $$;

create or replace function public.portal_reserve_otp_sms(p_daily_limit integer)
returns boolean language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_day date := (now() at time zone 'UTC')::date;
  v_count integer;
begin
  if p_daily_limit is null or p_daily_limit < 1 or p_daily_limit > 100000 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('portal-otp-global-sms', 0));
  delete from public.phone_otp_global_limits where limit_day < v_day - 2;
  insert into public.phone_otp_global_limits(limit_day, sent_count)
    values(v_day, 0) on conflict(limit_day) do nothing;
  update public.phone_otp_global_limits
    set sent_count = sent_count + 1
    where limit_day = v_day and sent_count < p_daily_limit
    returning sent_count into v_count;
  return found;
end; $$;

revoke all on function public.portal_reserve_otp_ip(text) from public, anon, authenticated;
revoke all on function public.portal_reserve_otp_sms(integer) from public, anon, authenticated;
grant execute on function public.portal_reserve_otp_ip(text) to service_role;
grant execute on function public.portal_reserve_otp_sms(integer) to service_role;
