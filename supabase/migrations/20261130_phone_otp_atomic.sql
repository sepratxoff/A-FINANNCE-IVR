-- STAGING FIRST: apply only after reviewing role grants and concurrency tests.
-- No customer rows or tables are recreated. These RPCs operate on the existing
-- service-role-only phone_otp_codes table. Never allow anon/authenticated access.
create or replace function public.portal_issue_otp(p_phone text, p_hash text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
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
  -- Make earlier codes unusable; a re-request must not create extra guesses.
  update public.phone_otp_codes set verified_at=now() where phone_e164=p_phone and verified_at is null;
  insert into public.phone_otp_codes(phone_e164,code_hash,expires_at,attempts)
    values(p_phone,p_hash,now()+interval '10 minutes',0);
  return true;
end; $$;

create or replace function public.portal_verify_otp(p_phone text, p_hash text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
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
revoke all on function public.portal_issue_otp(text,text) from public, anon, authenticated;
revoke all on function public.portal_verify_otp(text,text) from public, anon, authenticated;
grant execute on function public.portal_issue_otp(text,text) to service_role;
grant execute on function public.portal_verify_otp(text,text) to service_role;
