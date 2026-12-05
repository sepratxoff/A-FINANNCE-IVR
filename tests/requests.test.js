import test from 'node:test';
import assert from 'node:assert/strict';
import { validateServiceRequest } from '../server/requests.js';
import { createHandler } from '../api/requests.js';
import { signSession } from '../server/security.js';

const secret = 'test-session-secret-longer-than-32-characters';
const uuid = '12345678-aaaa-bbbb-cccc-123456789abc';
const verifiedCookie = (applicantId = 'trusted') => 'gl_session=' + signSession({
  applicantId, phoneVerified: true, verifiedPhone: '+19035551234',
}, secret);
const res = () => ({
  headers: {},
  setHeader(key, value) { this.headers[key] = value; },
  status(n) { this.statusCode = n; return this; },
  json(data) { this.data = data; return this; },
});
const postRequest = (body = {}) => ({
  method: 'POST',
  headers: { origin: 'https://example.com', host: 'example.com', cookie: verifiedCookie() },
  body,
});

test('service request validation rejects invalid types and oversized or malformed data', () => {
  assert.equal(validateServiceRequest({ request_type: 'apply_loan', language: 'es' }), null);
  assert.equal(validateServiceRequest({ request_type: 'change_insurance', language: 'es', policy_number: 'x', change_type: 'invalid' }), null);
  assert.equal(validateServiceRequest({ request_type: 'renew_loan', language: 'es', renewal_type: 'same', note: 'x'.repeat(1001) }), null);
  assert.equal(validateServiceRequest({ request_type: 'renew_loan', language: 'en', renewal_type: 'same', sms_updates_opt_in: 'yes' }), null);
  assert.equal(validateServiceRequest({ request_type: 'renew_loan', language: 'en', renewal_type: 'same' }).smsUpdatesOptIn, false);
  assert.deepEqual(validateServiceRequest({ request_type: 'renew_loan', language: 'en', renewal_type: 'same', loan_number: ' LN-101 ' }).payload, {
    renewal_type: 'same', note: '', loan_number: 'LN-101',
  });
  assert.equal(validateServiceRequest({ request_type: 'id_card_request', language: 'en', policy_number: 'P-1', loan_number: 'LN-101' }), null);
});

test('authenticated requests derive identity and verified phone from the signed OTP session', async () => {
  process.env.SESSION_COOKIE_SECRET = secret;
  let args;
  const handler = createHandler({
    isEnabled: () => true,
    getDb: () => ({ rpc: async (_name, input) => { args = input; return { data: uuid, error: null }; } }),
    notificationsOn: () => false,
    staffNotificationsOn: () => false,
  });
  const response = res();
  await handler(postRequest({
    request_type: 'id_card_request', language: 'es', policy_number: 'TX1',
    applicant_id: 'attacker', phone_e164: '+19999999999', attachment_urls: ['fake'],
  }), response);

  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.data, {
    ok: true,
    referenceCode: 'GL-12345678-AAAA-BBBB-CCCC-123456789ABC',
    status: 'new',
    smsUpdatesOptIn: false,
    notificationsEnabled: false,
  });
  assert.equal(args.p_applicant, 'trusted');
  assert.equal(args.p_verified_phone, '+19035551234');
  assert.equal(args.p_staff_notification, false);
  assert.deepEqual(args.p_payload, {});
  assert.equal(args.p_policy, 'TX1');
});

test('customer SMS consent is explicit and notification delivery is non-blocking', async () => {
  process.env.SESSION_COOKIE_SECRET = secret;
  let args;
  let workerCalls = 0;
  const handler = createHandler({
    isEnabled: () => true,
    getDb: () => ({ rpc: async (_name, input) => { args = input; return { data: uuid, error: null }; } }),
    notificationsOn: () => true,
    staffNotificationsOn: () => true,
    processNotifications: async () => { workerCalls += 1; throw Error('provider unavailable'); },
  });
  const response = res();
  await handler(postRequest({ request_type: 'renew_loan', language: 'en', renewal_type: 'same', sms_updates_opt_in: true }), response);
  assert.equal(response.statusCode, 201);
  assert.equal(response.data.smsUpdatesOptIn, true);
  assert.equal(response.data.notificationsEnabled, true);
  assert.equal(args.p_sms_updates_opt_in, true);
  assert.equal(args.p_staff_notification, true);
  assert.equal(workerCalls, 1);
});

test('customer request history is scoped to the verified applicant and exposes no request details', async () => {
  process.env.SESSION_COOKIE_SECRET = secret;
  let filters = [];
  let selection = '';
  const query = {
    select(value) { selection = value; return this; },
    eq(column, value) { filters.push([column, value]); return this; },
    order() { return this; },
    limit: async () => ({ data: [{
      id: uuid, request_type: 'change_insurance', status: 'in_progress', language: 'es',
      created_at: '2026-11-30T10:00:00Z', updated_at: '2026-11-30T11:00:00Z', sms_updates_opt_in: false,
      customer_name: 'Not returned', phone_e164: '+19035551234', payload: { note: 'Not returned' },
    }], error: null }),
  };
  const handler = createHandler({
    isEnabled: () => true,
    getDb: () => ({ from: () => query }),
    notificationsOn: () => false,
  });
  const response = res();
  await handler({ method: 'GET', headers: { cookie: verifiedCookie() } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(filters, [['applicant_id', 'trusted']]);
  assert.match(selection, /status/);
  assert.doesNotMatch(selection, /phone_e164|payload|customer_name/);
  assert.equal(response.data.requests[0].referenceCode, 'GL-12345678-AAAA-BBBB-CCCC-123456789ABC');
  assert.equal(response.data.requests[0].status, 'in_progress');
  assert.equal(response.data.requests[0].smsUpdatesOptIn, false);
  assert.equal(JSON.stringify(response.data).includes('Not returned'), false);
});

test('requests fail closed without OTP, same-origin, enabled service or a valid database result', async () => {
  process.env.SESSION_COOKIE_SECRET = secret;
  let called = 0;
  const handler = createHandler({
    isEnabled: () => true,
    getDb: () => ({ rpc: async () => { called += 1; return { data: null, error: null }; } }),
    notificationsOn: () => false,
  });
  let response = res();
  await handler({ method: 'POST', headers: { host: 'example.com', origin: 'https://evil.test' }, body: {} }, response);
  assert.equal(response.statusCode, 403);
  response = res();
  await handler({ method: 'POST', headers: { host: 'example.com', origin: 'https://example.com' }, body: {} }, response);
  assert.equal(response.statusCode, 401);
  response = res();
  await handler({ method: 'POST', headers: { origin: 'https://example.com', host: 'example.com', cookie: 'gl_session=' + signSession({ applicantId: 'legacy' }, secret) }, body: {} }, response);
  assert.equal(response.statusCode, 401);
  assert.equal(called, 0);

  response = res();
  await createHandler({ isEnabled: () => false })({ method: 'GET', headers: {} }, response);
  assert.equal(response.statusCode, 503);

  response = res();
  await handler(postRequest({ request_type: 'renew_loan', language: 'en', renewal_type: 'same' }), response);
  assert.equal(response.statusCode, 429);
  assert.equal(response.data.ok, false);
  assert.equal(called, 1);
});
