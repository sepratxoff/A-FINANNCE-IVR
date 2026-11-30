-- PUBLIC FICTIONAL FIXTURES ONLY. Never store customer information here.
create table public.greenlite_demo_accounts (id integer primary key check (id between 1 and 5), display_name text not null, policy_number text not null, loan_number text, balance numeric(10,2), zip text not null);
alter table public.greenlite_demo_accounts enable row level security;
revoke all on public.greenlite_demo_accounts from public, anon, authenticated;
grant select on public.greenlite_demo_accounts to anon, authenticated;
create policy greenlite_demo_public_read on public.greenlite_demo_accounts for select to anon, authenticated using (true);
insert into public.greenlite_demo_accounts (id,display_name,policy_number,loan_number,balance,zip) values (1,'Ana Ejemplo','DEMO-POL-001','DEMO-LN-001',1200.00,'75670'),(2,'Luis Ejemplo','DEMO-POL-002','DEMO-LN-002',500.00,'75670'),(3,'María Ejemplo','DEMO-POL-003',null,null,'75670'),(4,'José Ejemplo','DEMO-POL-004','DEMO-LN-004',875.00,'75670'),(5,'Carmen Ejemplo','DEMO-POL-005','DEMO-LN-005',1500.00,'75670');
