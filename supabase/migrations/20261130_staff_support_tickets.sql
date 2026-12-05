-- STAGING ONLY. Depends on 20261130_service_request_queue_and_notifications.sql.
-- Individual staff identities are provisioned through Supabase Auth and mapped
-- to this private allowlist. No customer or staff data is exposed to anon/authenticated.

create table if not exists public.staff_members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  role text not null default 'staff' check (role in ('staff','manager')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  service_request_id uuid unique references public.service_requests(id) on delete cascade,
  applicant_id text not null,
  ticket_type text not null check (ticket_type in ('service_request','callback')),
  request_type text not null check (request_type in ('change_insurance','renew_loan','id_card_request','callback')),
  customer_name text not null check (length(trim(customer_name)) between 1 and 160),
  phone_e164 text not null check (phone_e164 ~ '^\+1[0-9]{10}$'),
  source_route text not null check (source_route in ('home','pay-insurance','renew-loan','pay-loan','apply-loan','faq','change-insurance','insurance-card')),
  policy_number text,
  carrier_slug text,
  loan_number text,
  preferred_callback_window text check (preferred_callback_window in ('morning','afternoon','anytime')),
  customer_message text check (customer_message is null or length(customer_message) <= 1000),
  language text not null check (language in ('es','en')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  context_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(context_snapshot) = 'object'),
  status text not null default 'new' check (status in ('new','in_progress','completed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_staff_id uuid references public.staff_members(id) on delete set null,
  last_updated_by uuid references public.staff_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_ticket_source_shape_check check (
    (ticket_type = 'callback' and request_type = 'callback' and service_request_id is null and preferred_callback_window is not null) or
    (ticket_type = 'service_request' and request_type <> 'callback' and service_request_id is not null and preferred_callback_window is null)
  )
);

create table if not exists public.support_ticket_notes (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  staff_member_id uuid not null references public.staff_members(id) on delete restrict,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.support_ticket_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  staff_member_id uuid references public.staff_members(id) on delete set null,
  event_type text not null check (event_type in ('created','ticket_updated','note_added')),
  from_status text check (from_status in ('new','in_progress','completed')),
  to_status text check (to_status in ('new','in_progress','completed')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists support_tickets_queue_idx
  on public.support_tickets(status, priority, created_at desc);
create index if not exists support_tickets_applicant_created_idx
  on public.support_tickets(applicant_id, created_at desc);
create index if not exists support_tickets_assigned_status_idx
  on public.support_tickets(assigned_staff_id, status, updated_at desc);
create index if not exists support_ticket_notes_ticket_created_idx
  on public.support_ticket_notes(ticket_id, created_at);
create index if not exists support_ticket_events_ticket_created_idx
  on public.support_ticket_events(ticket_id, created_at desc);

alter table public.staff_members enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_notes enable row level security;
alter table public.support_ticket_events enable row level security;
revoke all on public.staff_members from public, anon, authenticated;
revoke all on public.support_tickets from public, anon, authenticated;
revoke all on public.support_ticket_notes from public, anon, authenticated;
revoke all on public.support_ticket_events from public, anon, authenticated;
grant select on public.staff_members to service_role;
grant select on public.support_tickets to service_role;
grant select on public.support_ticket_notes to service_role;
grant select on public.support_ticket_events to service_role;

-- Create one staff-facing ticket for each customer request, preserving its GL-UUID reference.
create or replace function public.portal_sync_service_request_ticket()
returns trigger language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_route text;
  v_loan_number text;
  v_loan_type text;
  v_renewal_eligible boolean;
begin
  if tg_op = 'INSERT' then
    v_route := case new.request_type
      when 'change_insurance' then 'change-insurance'
      when 'renew_loan' then 'renew-loan'
      when 'id_card_request' then 'insurance-card'
      else 'home'
    end;
    v_loan_number := nullif(trim(new.payload->>'loan_number'), '');
    if v_loan_number is not null then
      select loan_number, loan_type, renewal_eligible
        into v_loan_number, v_loan_type, v_renewal_eligible
        from public.loans
        where applicant_id = new.applicant_id and loan_number = v_loan_number and status = 'Active'
        limit 1;
      if not found then
        v_loan_number := null;
        v_loan_type := null;
        v_renewal_eligible := null;
      end if;
    end if;

    insert into public.support_tickets(
      id, service_request_id, applicant_id, ticket_type, request_type,
      customer_name, phone_e164, source_route, policy_number, carrier_slug, loan_number,
      language, payload, context_snapshot, status, created_at, updated_at
    ) values (
      new.id, new.id, new.applicant_id, 'service_request', new.request_type,
      new.customer_name, new.phone_e164, v_route, new.policy_number, new.carrier_slug, v_loan_number,
      new.language, coalesce(new.payload, '{}'::jsonb),
      jsonb_build_object('source_route', v_route, 'policy_number', new.policy_number,
        'carrier_slug', new.carrier_slug, 'loan_number', v_loan_number,
        'loan_type', v_loan_type, 'renewal_eligible', v_renewal_eligible),
      new.status, new.created_at, coalesce(new.updated_at, new.created_at)
    ) on conflict (service_request_id) do nothing;
    insert into public.support_ticket_events(ticket_id, event_type, details, created_at)
      values(new.id, 'created', jsonb_build_object('ticket_type','service_request'), new.created_at)
      on conflict do nothing;
    return new;
  end if;

  if old.status is distinct from new.status then
    update public.support_tickets
      set status = new.status, updated_at = coalesce(new.updated_at, now())
      where service_request_id = new.id;
  end if;
  return new;
end; $$;

revoke all on function public.portal_sync_service_request_ticket() from public, anon, authenticated;

drop trigger if exists portal_service_request_ticket_insert on public.service_requests;
create trigger portal_service_request_ticket_insert
  after insert on public.service_requests
  for each row execute function public.portal_sync_service_request_ticket();

drop trigger if exists portal_service_request_ticket_status on public.service_requests;
create trigger portal_service_request_ticket_status
  after update of status on public.service_requests
  for each row execute function public.portal_sync_service_request_ticket();

insert into public.support_tickets(
  id, service_request_id, applicant_id, ticket_type, request_type,
  customer_name, phone_e164, source_route, policy_number, carrier_slug, loan_number,
  language, payload, context_snapshot, status, created_at, updated_at
)
select
  r.id, r.id, r.applicant_id, 'service_request', r.request_type,
  r.customer_name, r.phone_e164,
  case r.request_type
    when 'change_insurance' then 'change-insurance'
    when 'renew_loan' then 'renew-loan'
    when 'id_card_request' then 'insurance-card'
    else 'home'
  end,
  r.policy_number, r.carrier_slug, loan.loan_number, r.language, coalesce(r.payload, '{}'::jsonb),
  jsonb_build_object('source_route', case r.request_type
    when 'change_insurance' then 'change-insurance'
    when 'renew_loan' then 'renew-loan'
    when 'id_card_request' then 'insurance-card'
    else 'home'
  end, 'policy_number', r.policy_number, 'carrier_slug', r.carrier_slug,
    'loan_number', loan.loan_number, 'loan_type', loan.loan_type,
    'renewal_eligible', loan.renewal_eligible),
  r.status, r.created_at, coalesce(r.updated_at, r.created_at)
from public.service_requests as r
left join lateral (
  select l.loan_number, l.loan_type, l.renewal_eligible
  from public.loans as l
  where l.applicant_id = r.applicant_id
    and l.loan_number = nullif(trim(r.payload->>'loan_number'), '')
    and l.status = 'Active'
  limit 1
) as loan on true
on conflict (service_request_id) do nothing;

insert into public.support_ticket_events(ticket_id, event_type, details, created_at)
select t.id, 'created', jsonb_build_object('ticket_type','service_request'), t.created_at
from public.support_tickets as t
where t.ticket_type = 'service_request'
  and not exists (select 1 from public.support_ticket_events as e where e.ticket_id = t.id and e.event_type = 'created');

-- Callback identity and account context are looked up server-side from the OTP session.
create or replace function public.portal_create_callback_ticket(
  p_applicant text,
  p_verified_phone text,
  p_source_route text,
  p_policy_number text,
  p_loan_number text,
  p_preferred_callback_window text,
  p_language text,
  p_customer_message text default null
) returns uuid language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_customer_name text;
  v_carrier_slug text;
  v_policy_number text;
  v_loan_number text;
  v_loan_type text;
  v_renewal_eligible boolean;
  v_ticket uuid;
  v_recent_count integer;
begin
  if p_applicant is null or p_verified_phone is null
     or p_verified_phone !~ '^\+1[0-9]{10}$'
     or p_source_route is null or p_source_route not in ('home','pay-insurance','renew-loan','pay-loan','apply-loan','faq','change-insurance','insurance-card')
     or p_preferred_callback_window is null or p_preferred_callback_window not in ('morning','afternoon','anytime')
     or p_language is null or p_language not in ('es','en')
     or (p_customer_message is not null and length(p_customer_message) > 1000) then
    return null;
  end if;
  if (p_policy_number is not null and (length(trim(p_policy_number)) = 0 or length(p_policy_number) > 100))
     or (p_loan_number is not null and (length(trim(p_loan_number)) = 0 or length(p_loan_number) > 100)) then
    return null;
  end if;
  if p_source_route in ('pay-loan','renew-loan') and p_policy_number is not null then return null; end if;
  if p_source_route not in ('pay-loan','renew-loan') and p_loan_number is not null then return null; end if;

  perform pg_advisory_xact_lock(hashtextextended('portal-callback:' || p_applicant, 0));
  select count(*) into v_recent_count from public.support_tickets
    where applicant_id = p_applicant and ticket_type = 'callback' and created_at > now() - interval '10 minutes';
  if v_recent_count >= 3 then return null; end if;

  select coalesce(nullif(trim(account_name),''), nullif(trim(concat_ws(' ', first_name, last_name)),''))
    into v_customer_name from public.applicants where applicant_id = p_applicant;
  if not found or v_customer_name is null then return null; end if;

  if not exists (
    select 1 from public.applicant_phones
      where applicant_id = p_applicant and phone_e164 = p_verified_phone
    union all
    select 1 from public.loans
      where applicant_id = p_applicant and phone_e164 = p_verified_phone
  ) then
    return null;
  end if;

  if p_policy_number is not null then
    select policy_number, resolved_carrier_slug into v_policy_number, v_carrier_slug
      from public.policies
      where applicant_id = p_applicant and policy_number = trim(p_policy_number) and status = 'Active'
      limit 1;
    if not found then return null; end if;
  end if;

  if p_loan_number is not null then
    select loan_number, loan_type, renewal_eligible into v_loan_number, v_loan_type, v_renewal_eligible
      from public.loans
      where applicant_id = p_applicant and loan_number = trim(p_loan_number) and status = 'Active'
      limit 1;
    if not found then return null; end if;
  end if;

  insert into public.support_tickets(
    applicant_id, ticket_type, request_type, customer_name, phone_e164,
    source_route, policy_number, carrier_slug, loan_number,
    preferred_callback_window, customer_message, language, payload, context_snapshot
  ) values (
    p_applicant, 'callback', 'callback', v_customer_name, p_verified_phone,
    p_source_route, v_policy_number, v_carrier_slug, v_loan_number,
    p_preferred_callback_window, nullif(trim(coalesce(p_customer_message,'')),''), p_language,
    jsonb_build_object('preferred_callback_window', p_preferred_callback_window,
      'customer_message', nullif(trim(coalesce(p_customer_message,'')),'')),
    jsonb_build_object('source_route', p_source_route, 'policy_number', v_policy_number,
      'carrier_slug', v_carrier_slug, 'loan_number', v_loan_number,
      'loan_type', v_loan_type, 'renewal_eligible', v_renewal_eligible)
  ) returning id into v_ticket;

  insert into public.support_ticket_events(ticket_id, event_type, details)
    values(v_ticket, 'created', jsonb_build_object('ticket_type','callback','source_route',p_source_route));
  return v_ticket;
end; $$;

-- All staff write operations are auditable and execute as one transaction.
create or replace function public.portal_staff_update_ticket(
  p_ticket uuid,
  p_status text,
  p_priority text,
  p_assigned_staff uuid,
  p_actor uuid
) returns uuid language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_ticket public.support_tickets%rowtype;
  v_result uuid;
begin
  if p_ticket is null or p_status is null or p_status not in ('new','in_progress','completed')
     or p_priority is null or p_priority not in ('low','normal','high','urgent')
     or p_actor is null then
    return null;
  end if;
  if not exists (select 1 from public.staff_members where id = p_actor and is_active) then return null; end if;
  if p_assigned_staff is not null and not exists (
    select 1 from public.staff_members where id = p_assigned_staff and is_active
  ) then return null; end if;

  select * into v_ticket from public.support_tickets where id = p_ticket for update;
  if not found then return null; end if;

  if v_ticket.service_request_id is not null then
    v_result := public.portal_update_service_request(v_ticket.service_request_id, p_status, p_actor::text);
    if v_result is null then return null; end if;
  elsif (v_ticket.status = 'completed' and p_status <> 'completed')
     or (p_status = 'new' and v_ticket.status <> 'in_progress') then
    return null;
  end if;

  update public.support_tickets
    set status = p_status, priority = p_priority, assigned_staff_id = p_assigned_staff,
        last_updated_by = p_actor, updated_at = now()
    where id = p_ticket;

  if v_ticket.status is distinct from p_status or v_ticket.priority is distinct from p_priority
     or v_ticket.assigned_staff_id is distinct from p_assigned_staff then
    insert into public.support_ticket_events(
      ticket_id, staff_member_id, event_type, from_status, to_status, details
    ) values (
      p_ticket, p_actor, 'ticket_updated', v_ticket.status, p_status,
      jsonb_build_object(
        'priority_from', v_ticket.priority, 'priority_to', p_priority,
        'assigned_staff_from', v_ticket.assigned_staff_id, 'assigned_staff_to', p_assigned_staff
      )
    );
  end if;
  return p_ticket;
end; $$;

create or replace function public.portal_staff_add_ticket_note(
  p_ticket uuid,
  p_note text,
  p_actor uuid
) returns bigint language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_note_id bigint;
begin
  if p_ticket is null or p_actor is null or p_note is null
     or length(trim(p_note)) < 1 or length(p_note) > 2000 then return null; end if;
  if not exists (select 1 from public.staff_members where id = p_actor and is_active) then return null; end if;
  if not exists (select 1 from public.support_tickets where id = p_ticket) then return null; end if;

  insert into public.support_ticket_notes(ticket_id, staff_member_id, body)
    values(p_ticket, p_actor, trim(p_note)) returning id into v_note_id;
  update public.support_tickets set updated_at = now(), last_updated_by = p_actor where id = p_ticket;
  insert into public.support_ticket_events(ticket_id, staff_member_id, event_type, details)
    values(p_ticket, p_actor, 'note_added', jsonb_build_object('note_id', v_note_id));
  return v_note_id;
end; $$;

revoke all on function public.portal_create_callback_ticket(text,text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.portal_staff_update_ticket(uuid,text,text,uuid,uuid) from public, anon, authenticated;
revoke all on function public.portal_staff_add_ticket_note(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.portal_create_callback_ticket(text,text,text,text,text,text,text,text) to service_role;
grant execute on function public.portal_staff_update_ticket(uuid,text,text,uuid,uuid) to service_role;
grant execute on function public.portal_staff_add_ticket_note(uuid,text,uuid) to service_role;
