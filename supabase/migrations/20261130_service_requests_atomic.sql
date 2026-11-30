-- STAGING ONLY: review and test before applying to any customer database.
-- The trusted server supplies the applicant from its verified session, never the browser.
create or replace function public.portal_create_service_request(
  p_applicant text, p_type text, p_language text, p_policy text, p_payload jsonb
) returns uuid language plpgsql security definer set search_path=public, pg_temp as $$
declare v_phone text; v_name text; v_carrier text; v_id uuid; v_count integer;
begin
  if p_type not in ('change_insurance','renew_loan','id_card_request') or p_language not in ('es','en')
     or p_applicant is null or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or octet_length(p_payload::text)>2048 then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('portal-request:' || p_applicant, 0));
  select count(*) into v_count from public.service_requests
    where applicant_id=p_applicant and created_at>now()-interval '10 minutes';
  if v_count >= 3 then return null; end if;
  select account_name into v_name from public.applicants where applicant_id=p_applicant;
  if not found then return null; end if;
  -- A verified customer record is required. Never accept a phone from the browser.
  select phone_e164 into v_phone from public.applicant_phones
    where applicant_id=p_applicant and phone_e164 ~ '^\+1[0-9]{10}$'
    order by (relation='Insured') desc nulls last, (phone_type='cell') desc nulls last, id limit 1;
  if v_phone is null then return null; end if;
  if p_type in ('change_insurance','id_card_request') then
    select resolved_carrier_slug into v_carrier from public.policies
      where applicant_id=p_applicant and policy_number=p_policy and status='Active' limit 1;
    if not found then return null; end if;
  end if;
  insert into public.service_requests(applicant_id,customer_name,phone_e164,request_type,language,policy_number,carrier_slug,payload,status)
    values(p_applicant,v_name,v_phone,p_type,p_language,case when p_type='renew_loan' then null else p_policy end,v_carrier,p_payload,'new')
    returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.portal_create_service_request(text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.portal_create_service_request(text,text,text,text,jsonb) to service_role;
