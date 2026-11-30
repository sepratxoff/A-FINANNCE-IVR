-- Public fictional fixtures only; does not update the real carrier table.
alter table public.greenlite_demo_accounts add column carrier_name text not null default 'Example Insurance';
update public.greenlite_demo_accounts set carrier_name = case id when 1 then 'Allinsco' when 2 then 'Example Insurance Company A' when 3 then 'Example Insurance Company B' when 4 then 'Example Insurance Company C' else 'Example Insurance Company D' end;
