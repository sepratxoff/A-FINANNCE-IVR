import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync(new URL('../supabase/migrations/20261130_staff_support_tickets.sql', import.meta.url), 'utf8');
const requestMigration = fs.readFileSync(new URL('../supabase/migrations/20261130_service_request_queue_and_notifications.sql', import.meta.url), 'utf8');

test('staff ticket migration maps Supabase Auth users to a private allowlist and protects all ticket tables', () => {
  assert.match(migration, /auth_user_id uuid not null unique references auth\.users\(id\)/);
  assert.match(migration, /alter table public\.staff_members enable row level security/);
  for (const table of ['support_tickets', 'support_ticket_notes', 'support_ticket_events']) {
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(migration, new RegExp(`revoke all on public\\.${table} from public, anon, authenticated`));
  }
  assert.match(migration, /service_role/);
  assert.match(migration, /create trigger portal_service_request_ticket_insert/);
  assert.match(migration, /create trigger portal_service_request_ticket_status/);
  assert.match(migration, /references public\.service_requests\(id\) on delete cascade/);
});

test('callback RPC derives identity from verified server values and validates related account records', () => {
  assert.match(migration, /p_verified_phone text/);
  assert.ok(migration.includes("p_verified_phone !~ '^\\+1[0-9]{10}$'"));
  assert.match(migration, /phone_e164 = p_verified_phone/);
  assert.match(migration, /policy_number = trim\(p_policy_number\).*status = 'Active'/s);
  assert.match(migration, /loan_number = trim\(p_loan_number\).*status = 'Active'/s);
  assert.match(migration, /hashtextextended\('portal-callback:'/);
  assert.match(migration, /v_recent_count >= 3/);
});

test('ticket write RPCs require active staff, audit changes, keep notes separate, and are not callable by browser roles', () => {
  assert.match(migration, /where id = p_actor and is_active/);
  assert.match(migration, /portal_staff_update_ticket/);
  assert.match(migration, /portal_staff_add_ticket_note/);
  assert.match(migration, /insert into public\.support_ticket_events/);
  assert.match(migration, /insert into public\.support_ticket_notes/);
  assert.match(migration, /revoke all on function public\.portal_staff_update_ticket\(uuid,text,text,uuid,uuid\) from public, anon, authenticated/);
  assert.match(migration, /revoke all on function public\.portal_staff_add_ticket_note\(uuid,text,uuid\) from public, anon, authenticated/);
});

test('renewal requests validate the selected loan before storing its number in staff ticket context', () => {
  assert.match(requestMigration, /p_payload \? 'loan_number'/);
  assert.match(requestMigration, /loan_number = v_loan_number and status = 'Active'/);
  assert.match(migration, /new\.payload->>'loan_number'/);
});
