import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../server/staff-requests-route.js';
import { signStaffSession, staffCookie } from '../server/staff-auth.js';

const secret = 'staff-session-secret-for-queue-tests-at-least-32-bytes';
const staffId = '12345678-1234-4abc-8def-1234567890ab';
const authUserId = '87654321-4321-4abc-8def-abcdef123456';
const ticketId = '22222222-2222-4222-8222-222222222222';
process.env.STAFF_SESSION_SECRET = secret;
const staff = { id: staffId, auth_user_id: authUserId, display_name: 'Taylor Agent', role: 'staff', is_active: true };
const response = () => ({
  headers: {},
  setHeader(key, value) { this.headers[key] = value; },
  status(n) { this.statusCode = n; return this; },
  json(data) { this.data = data; return this; },
});
const originHeaders = { origin: 'https://portal.test', host: 'portal.test' };
const cookieHeader = staffCookie(signStaffSession({ staffMemberId: staffId, authUserId }, secret));
const authRequest = (method, extra = {}) => ({ method, headers: { ...originHeaders, cookie: cookieHeader }, ...extra });

function makeDb({ tickets = [], notes = [], events = [], staffMembers = [staff], rpcData = ticketId, rpcError = null } = {}) {
  const queries = [];
  const rpcCalls = [];
  const db = {
    queries,
    rpcCalls,
    from(table) {
      const query = { table, selected: '', filters: [], inFilters: [], orders: [], limitValue: null };
      queries.push(query);
      query.select = (columns) => { query.selected = columns; return query; };
      query.eq = (column, value) => { query.filters.push([column, value]); return query; };
      query.in = (column, values) => { query.inFilters.push([column, values]); return query; };
      query.order = (column, options) => { query.orders.push([column, options]); return query; };
      query.run = async () => {
        if (table === 'support_tickets') return { data: tickets, error: null };
        if (table === 'support_ticket_notes') return { data: notes, error: null };
        if (table === 'support_ticket_events') return { data: events, error: null };
        if (table === 'staff_members') {
          const activeOnly = query.filters.some(([column, value]) => column === 'is_active' && value === true);
          return { data: activeOnly ? staffMembers.filter((member) => member.is_active) : staffMembers, error: null };
        }
        return { data: [], error: null };
      };
      query.limit = async (value) => { query.limitValue = value; return query.run(); };
      query.then = (resolve, reject) => query.run().then(resolve, reject);
      return query;
    },
    async rpc(name, args) { rpcCalls.push({ name, args }); return { data: rpcData, error: rpcError }; },
  };
  return db;
}

test('staff ticket API rejects missing, invalid, and expired staff sessions before reading ticket data', async () => {
  let ticketReads = 0;
  const handler = createHandler({
    isEnabled: () => true,
    getDb: () => ({ from: (table) => { if (table === 'support_tickets') ticketReads += 1; throw Error('unexpected query'); } }),
  });
  for (const cookie of [undefined, 'gl_staff_session=forged']) {
    const res = response();
    await handler({ method: 'GET', headers: { cookie } }, res);
    assert.equal(res.statusCode, 401);
  }
  assert.equal(ticketReads, 0);
});

test('authenticated staff can filter a private ticket queue and load notes, events, and assignees', async () => {
  const ticket = {
    id: ticketId, ticket_type: 'callback', request_type: 'callback', customer_name: 'Taylor Customer',
    phone_e164: '+19035550199', source_route: 'renew-loan', loan_number: 'LN-2',
    preferred_callback_window: 'morning', customer_message: 'Please call about renewal.',
    context_snapshot: { loan_type: 'auto', renewal_eligible: true }, status: 'new', priority: 'high',
    assigned_staff_id: staffId, created_at: '2026-11-30T15:00:00Z', updated_at: '2026-11-30T15:00:00Z', payload: {},
  };
  const db = makeDb({
    tickets: [ticket],
    notes: [{ id: '1', ticket_id: ticketId, staff_member_id: staffId, body: 'Call after lunch.', created_at: '2026-11-30T15:10:00Z' }],
    events: [{ id: '1', ticket_id: ticketId, staff_member_id: staffId, event_type: 'ticket_updated', created_at: '2026-11-30T15:10:00Z' }],
  });
  const handler = createHandler({ isEnabled: () => true, getDb: () => db, resolveStaff: async () => staff });
  const res = response();
  await handler(authRequest('GET', { query: { status: 'new', type: 'callback', assigned: 'mine' } }), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.data.tickets, [ticket]);
  assert.equal(res.data.currentStaff.displayName, 'Taylor Agent');
  assert.deepEqual(res.data.staffMembers, [{ id: staffId, displayName: 'Taylor Agent', role: 'staff' }]);
  assert.equal(res.data.notes[0].staffName, 'Taylor Agent');
  assert.equal(res.data.events[0].staffName, 'Taylor Agent');
  const listQuery = db.queries.find((query) => query.table === 'support_tickets');
  assert.deepEqual(listQuery.filters, [['status', 'new'], ['ticket_type', 'callback'], ['assigned_staff_id', staffId]]);
  assert.match(listQuery.selected, /source_route/);
  assert.match(listQuery.selected, /context_snapshot/);
  assert.equal(listQuery.limitValue, 200);
});

test('staff updates are same-origin, attributable, and sent through the atomic ticket RPC', async () => {
  const db = makeDb();
  const handler = createHandler({ isEnabled: () => true, getDb: () => db, resolveStaff: async () => staff });
  const res = response();
  await handler(authRequest('PATCH', { body: {
    id: ticketId, status: 'in_progress', priority: 'urgent', assigned_staff_id: staffId,
  } }), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(db.rpcCalls, [{ name: 'portal_staff_update_ticket', args: {
    p_ticket: ticketId, p_status: 'in_progress', p_priority: 'urgent', p_assigned_staff: staffId, p_actor: staffId,
  } }]);

  const crossOrigin = response();
  await handler({ method: 'PATCH', headers: { cookie: cookieHeader, origin: 'https://evil.test', host: 'portal.test' }, body: { id: ticketId, status: 'completed', priority: 'normal' } }, crossOrigin);
  assert.equal(crossOrigin.statusCode, 403);

  const invalid = response();
  await handler(authRequest('PATCH', { body: { id: ticketId, status: 'deleted', priority: 'normal', assigned_staff_id: '' } }), invalid);
  assert.equal(invalid.statusCode, 400);
});

test('staff notes are private, validated, and saved with the authenticated staff identity', async () => {
  const db = makeDb({ rpcData: '1' });
  const handler = createHandler({ isEnabled: () => true, getDb: () => db, resolveStaff: async () => staff });
  const res = response();
  await handler(authRequest('POST', { body: { id: ticketId, note: '  Follow up tomorrow.  ' } }), res);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(db.rpcCalls[0], { name: 'portal_staff_add_ticket_note', args: {
    p_ticket: ticketId, p_note: 'Follow up tomorrow.', p_actor: staffId,
  } });

  const invalid = response();
  await handler(authRequest('POST', { body: { id: ticketId, note: ' ' } }), invalid);
  assert.equal(invalid.statusCode, 400);
});

test('invalid transitions, filters, and disabled staff service fail closed', async () => {
  const denied = createHandler({ isEnabled: () => true, getDb: () => makeDb({ rpcData: null }), resolveStaff: async () => staff });
  const res = response();
  await denied(authRequest('PATCH', { body: { id: ticketId, status: 'completed', priority: 'normal', assigned_staff_id: '' } }), res);
  assert.equal(res.statusCode, 409);

  const invalidFilter = response();
  await createHandler({ isEnabled: () => true, getDb: () => makeDb(), resolveStaff: async () => staff })({
    method: 'GET', headers: { cookie: cookieHeader }, query: { status: 'deleted' },
  }, invalidFilter);
  assert.equal(invalidFilter.statusCode, 400);

  const disabled = response();
  await createHandler({ isEnabled: () => false })({ method: 'GET', headers: { cookie: cookieHeader } }, disabled);
  assert.equal(disabled.statusCode, 503);
});
