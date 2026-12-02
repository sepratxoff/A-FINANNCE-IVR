begin;

create function public.normalize_us_phone_for_login(p_value text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when digits ~ '^1[0-9]{10}$' then '+' || digits
    when digits ~ '^[0-9]{10}$' then '+1' || digits
    else null
  end
  from (
    select regexp_replace(p_value, '[^0-9]', '', 'g') as digits
  ) normalized;
$$;

revoke all on function public.normalize_us_phone_for_login(text)
from public, anon, authenticated;

grant execute on function public.normalize_us_phone_for_login(text)
to service_role;


create table public.applicant_login_directory (
  phone_id uuid primary key
    references public.applicant_phones(id)
    on update cascade
    on delete cascade,

  applicant_id text not null
    references public.applicants(applicant_id)
    on update cascade
    on delete cascade,

  account_name text not null,
  first_name text,
  last_name text,
  email text,
  applicant_type text,

  phone_e164 text,
  phone_raw text not null,
  phone_type text not null,
  relation text not null,
  contact_name text,

  login_phone_e164 text generated always as (
    coalesce(
      public.normalize_us_phone_for_login(phone_e164),
      public.normalize_us_phone_for_login(phone_raw)
    )
  ) stored,

  preferred_language text not null,
  applicant_labels text,
  branch text,
  assigned_producer text,
  csr text,

  tags text[] not null default array[]::text[],
  login_enabled boolean not null default true,

  source_synced_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index applicant_login_directory_applicant_idx
  on public.applicant_login_directory(applicant_id);

create index applicant_login_directory_phone_idx
  on public.applicant_login_directory(login_phone_e164);

create index applicant_login_directory_last_name_idx
  on public.applicant_login_directory(lower(last_name));

create index applicant_login_directory_tags_idx
  on public.applicant_login_directory using gin(tags);


alter table public.applicant_login_directory
enable row level security;

revoke all on table public.applicant_login_directory
from public, anon, authenticated;

grant select, insert, update, delete
on table public.applicant_login_directory
to service_role;


create function public.sync_applicant_login_directory_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.applicant_login_directory (
    phone_id,
    applicant_id,
    account_name,
    first_name,
    last_name,
    email,
    applicant_type,
    phone_e164,
    phone_raw,
    phone_type,
    relation,
    contact_name,
    preferred_language,
    applicant_labels,
    branch,
    assigned_producer,
    csr,
    source_synced_at,
    updated_at
  )
  select
    new.id,
    a.applicant_id,
    a.account_name,
    a.first_name,
    a.last_name,
    a.email,
    a.applicant_type,
    new.phone_e164,
    new.phone_raw,
    new.phone_type,
    new.relation,
    new.contact_name,
    a.preferred_language,
    a.applicant_labels,
    a.branch,
    a.assigned_producer,
    a.csr,
    a.synced_at,
    now()
  from public.applicants a
  where a.applicant_id = new.applicant_id
  on conflict (phone_id) do update set
    applicant_id = excluded.applicant_id,
    account_name = excluded.account_name,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    email = excluded.email,
    applicant_type = excluded.applicant_type,
    phone_e164 = excluded.phone_e164,
    phone_raw = excluded.phone_raw,
    phone_type = excluded.phone_type,
    relation = excluded.relation,
    contact_name = excluded.contact_name,
    preferred_language = excluded.preferred_language,
    applicant_labels = excluded.applicant_labels,
    branch = excluded.branch,
    assigned_producer = excluded.assigned_producer,
    csr = excluded.csr,
    source_synced_at = excluded.source_synced_at,
    updated_at = now();

  return new;
end;
$$;

revoke all
on function public.sync_applicant_login_directory_phone()
from public, anon, authenticated;


create function public.sync_applicant_login_directory_applicant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.applicant_login_directory
  set
    account_name = new.account_name,
    first_name = new.first_name,
    last_name = new.last_name,
    email = new.email,
    applicant_type = new.applicant_type,
    preferred_language = new.preferred_language,
    applicant_labels = new.applicant_labels,
    branch = new.branch,
    assigned_producer = new.assigned_producer,
    csr = new.csr,
    source_synced_at = new.synced_at,
    updated_at = now()
  where applicant_id = new.applicant_id;

  return new;
end;
$$;

revoke all
on function public.sync_applicant_login_directory_applicant()
from public, anon, authenticated;


create trigger sync_applicant_login_directory_phone_trigger
after insert or update on public.applicant_phones
for each row
execute function public.sync_applicant_login_directory_phone();

create trigger sync_applicant_login_directory_applicant_trigger
after update of
  account_name,
  first_name,
  last_name,
  email,
  applicant_type,
  preferred_language,
  applicant_labels,
  branch,
  assigned_producer,
  csr,
  synced_at
on public.applicants
for each row
execute function public.sync_applicant_login_directory_applicant();


insert into public.applicant_login_directory (
  phone_id,
  applicant_id,
  account_name,
  first_name,
  last_name,
  email,
  applicant_type,
  phone_e164,
  phone_raw,
  phone_type,
  relation,
  contact_name,
  preferred_language,
  applicant_labels,
  branch,
  assigned_producer,
  csr,
  source_synced_at
)
select
  p.id,
  a.applicant_id,
  a.account_name,
  a.first_name,
  a.last_name,
  a.email,
  a.applicant_type,
  p.phone_e164,
  p.phone_raw,
  p.phone_type,
  p.relation,
  p.contact_name,
  a.preferred_language,
  a.applicant_labels,
  a.branch,
  a.assigned_producer,
  a.csr,
  a.synced_at
from public.applicants a
join public.applicant_phones p
  on p.applicant_id = a.applicant_id;

commit;
