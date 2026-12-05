-- STAGING ONLY. Review the workflow, SMS opt-in and staff authorization before
-- applying. This migration never exposes customer request data to anon/authenticated.

alter table public.service_requests
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists sms_updates_opt_in boolean not null default false,
  add column if not exists sms_updates_consented_at timestamptz;

create table if not exists public.service_request_status_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.service_requests(id) on delete cascade,
  from_status text,
  to_status text not null check (to_status in ('new','in_progress','completed')),
  actor text not null default 'staff' check (length(actor) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.service_request_notification_outbox (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.service_requests(id) on delete cascade,
  event_type text not null check (event_type in ('customer_received','customer_status','staff_new')),
  recipient_phone text,
  language text not null check (language in ('es','en')),
  reference_code text not null check (reference_code ~ '^GL-[0-9A-F-]{36}$'),
  target_status text check (target_status in ('new','in_progress','completed')),
  status text not null default 'pending' check (status in ('pending','processing','delivered','failed')),
  attempts smallint not null default 0 check (attempts between 0 and 5),
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  delivered_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  constraint service_request_notification_recipient_check check (
    (event_type = 'staff_new' and recipient_phone is null) or
    (event_type <> 'staff_new' and recipient_phone is not null and recipient_phone ~ '^\+1[0-9]{10}$')
  )
);

create index if not exists service_request_status_events_request_created_idx
  on public.service_request_status_events(request_id, created_at desc);
create index if not exists service_request_notification_pending_idx
  on public.service_request_notification_outbox(status, available_at, created_at)
  where status in ('pending','processing');

alter table public.service_request_status_events enable row level security;
alter table public.service_request_notification_outbox enable row level security;
revoke all on public.service_request_status_events from public, anon, authenticated;
revoke all on public.service_request_notification_outbox from public, anon, authenticated;

-- The prior draft accepted only a policy lookup and would select a phone from
-- the database. Replace it with the phone from the signed, OTP-verified session
-- and verify that exact phone still belongs to this applicant.
drop function if exists public.portal_create_service_request(text,text,text,text,jsonb);
drop function if exists public.portal_create_service_request(text,text,text,text,jsonb,text,boolean);
create function public.portal_create_service_request(
  p_applicant text,
  p_type text,
  p_language text,
  p_policy text,
  p_payload jsonb,
  p_verified_phone text,
  p_sms_updates_opt_in boolean,
  p_staff_notification boolean
) returns uuid language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_name text;
  v_carrier text;
  v_loan_number text;
  v_id uuid;
  v_count integer;
begin
  if p_type is null or p_type not in ('change_insurance','renew_loan','id_card_request')
     or p_language is null or p_language not in ('es','en')
     or p_applicant is null
     or p_verified_phone is null or p_verified_phone !~ '^\+1[0-9]{10}$'
     or p_sms_updates_opt_in is null
     or p_staff_notification is null
     or p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or octet_length(p_payload::text) > 8192 then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('portal-request:' || p_applicant, 0));
  select count(*) into v_count from public.service_requests
    where applicant_id = p_applicant and created_at > now() - interval '10 minutes';
  if v_count >= 3 then return null; end if;

  select account_name into v_name from public.applicants where applicant_id = p_applicant;
  if not found then return null; end if;

  if not exists (
    select 1 from public.applicant_phones
      where applicant_id = p_applicant and phone_e164 = p_verified_phone
    union all
    select 1 from public.loans
      where applicant_id = p_applicant and phone_e164 = p_verified_phone
  ) then
    return null;
  end if;

  if p_type in ('change_insurance','id_card_request') then
    select resolved_carrier_slug into v_carrier from public.policies
      where applicant_id = p_applicant and policy_number = p_policy and status = 'Active'
      limit 1;
    if not found then return null; end if;
    if p_policy is null or length(trim(p_policy)) = 0 or length(p_policy) > 100 then return null; end if;
  elsif p_policy is not null then
    return null;
  end if;

  if p_type = 'renew_loan' and p_payload ? 'loan_number' then
    v_loan_number := nullif(trim(p_payload->>'loan_number'), '');
    if v_loan_number is null or length(v_loan_number) > 100 or not exists (
      select 1 from public.loans
        where applicant_id = p_applicant and loan_number = v_loan_number and status = 'Active'
    ) then
      return null;
    end if;
  elsif p_type <> 'renew_loan' and p_payload ? 'loan_number' then
    return null;
  end if;

  insert into public.service_requests(
    applicant_id, customer_name, phone_e164, request_type, language,
    policy_number, carrier_slug, payload, status, updated_at,
    sms_updates_opt_in, sms_updates_consented_at
  ) values (
    p_applicant, v_name, p_verified_phone, p_type, p_language,
    case when p_type = 'renew_loan' then null else trim(p_policy) end,
    v_carrier, p_payload, 'new', now(),
    p_sms_updates_opt_in, case when p_sms_updates_opt_in then now() else null end
  ) returning id into v_id;

  if p_sms_updates_opt_in then
    insert into public.service_request_notification_outbox(
      request_id, event_type, recipient_phone, language, reference_code, target_status
    ) values (
      v_id, 'customer_received', p_verified_phone, p_language, 'GL-' || upper(v_id::text), 'new'
    );
  end if;

  -- Staff notifications contain only a reference code. The recipient number is
  -- held in server-side configuration, never in the browser or request payload.
  if p_staff_notification then
    insert into public.service_request_notification_outbox(
      request_id, event_type, recipient_phone, language, reference_code, target_status
    ) values (
      v_id, 'staff_new', null, p_language, 'GL-' || upper(v_id::text), 'new'
    );
  end if;

  return v_id;
end; $$;

create or replace function public.portal_update_service_request(
  p_request uuid,
  p_status text,
  p_actor text default 'staff'
) returns uuid language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_request public.service_requests%rowtype;
begin
  if p_request is null or p_status is null or p_status not in ('new','in_progress','completed')
     or p_actor is null or length(p_actor) < 1 or length(p_actor) > 80
     or p_actor !~ '^[A-Za-z0-9 ._@-]+$' then
    return null;
  end if;

  select * into v_request from public.service_requests where id = p_request for update;
  if not found then return null; end if;
  if v_request.status = p_status then return v_request.id; end if;
  if v_request.status = 'completed'
     or (p_status = 'new' and v_request.status <> 'in_progress') then
    return null;
  end if;

  update public.service_requests
    set status = p_status, updated_at = now()
    where id = v_request.id;

  insert into public.service_request_status_events(request_id, from_status, to_status, actor)
    values(v_request.id, v_request.status, p_status, p_actor);

  if v_request.sms_updates_opt_in then
    insert into public.service_request_notification_outbox(
      request_id, event_type, recipient_phone, language, reference_code, target_status
    ) values (
      v_request.id, 'customer_status', v_request.phone_e164, v_request.language,
      'GL-' || upper(v_request.id::text), p_status
    );
  end if;

  return v_request.id;
end; $$;

create or replace function public.portal_claim_service_request_notifications(p_limit integer default 20)
returns table(
  notification_id bigint,
  request_id uuid,
  event_type text,
  recipient_phone text,
  language text,
  reference_code text,
  target_status text
) language plpgsql security definer set search_path=public, pg_temp as $$
begin
  if p_limit is null or p_limit < 1 then return; end if;

  update public.service_request_notification_outbox
    set status = 'failed', locked_until = null, last_error = 'expired'
    where status in ('pending','processing') and created_at < now() - interval '24 hours';

  return query
  with candidates as (
    select o.id
    from public.service_request_notification_outbox as o
    where o.attempts < 5 and o.created_at >= now() - interval '24 hours'
      and ((o.status = 'pending' and o.available_at <= now())
        or (o.status = 'processing' and o.locked_until < now()))
    order by o.created_at, o.id
    for update skip locked
    limit least(p_limit, 50)
  ), claimed as (
    update public.service_request_notification_outbox as o
      set status = 'processing', attempts = o.attempts + 1,
          locked_until = now() + interval '2 minutes', last_error = null
      from candidates as c where o.id = c.id
      returning o.id, o.request_id, o.event_type, o.recipient_phone,
                o.language, o.reference_code, o.target_status
  )
  select c.id, c.request_id, c.event_type, c.recipient_phone,
         c.language, c.reference_code, c.target_status
  from claimed as c;
end; $$;

create or replace function public.portal_finish_service_request_notification(
  p_notification bigint,
  p_sent boolean,
  p_error text default null
) returns boolean language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_attempts smallint;
  v_delay integer;
begin
  if p_notification is null or p_sent is null then return false; end if;
  select attempts into v_attempts from public.service_request_notification_outbox
    where id = p_notification and status = 'processing' for update;
  if not found then return false; end if;

  if p_sent then
    update public.service_request_notification_outbox
      set status = 'delivered', delivered_at = now(), locked_until = null, last_error = null
      where id = p_notification;
    return true;
  end if;

  v_delay := case v_attempts when 1 then 60 when 2 then 300 when 3 then 900 when 4 then 3600 else 3600 end;
  update public.service_request_notification_outbox
    set status = case when v_attempts >= 5 then 'failed' else 'pending' end,
        available_at = now() + make_interval(secs => v_delay),
        locked_until = null,
        last_error = left(coalesce(nullif(p_error,''),'delivery_failed'), 64)
    where id = p_notification;
  return true;
end; $$;

revoke all on function public.portal_create_service_request(text,text,text,text,jsonb,text,boolean,boolean) from public, anon, authenticated;
revoke all on function public.portal_update_service_request(uuid,text,text) from public, anon, authenticated;
revoke all on function public.portal_claim_service_request_notifications(integer) from public, anon, authenticated;
revoke all on function public.portal_finish_service_request_notification(bigint,boolean,text) from public, anon, authenticated;
grant execute on function public.portal_create_service_request(text,text,text,text,jsonb,text,boolean,boolean) to service_role;
grant execute on function public.portal_update_service_request(uuid,text,text) to service_role;
grant execute on function public.portal_claim_service_request_notifications(integer) to service_role;
grant execute on function public.portal_finish_service_request_notification(bigint,boolean,text) to service_role;
