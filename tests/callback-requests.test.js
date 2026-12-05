import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../api/callback-requests.js';
import { cookie, signSession } from '../server/security.js';
import { validateCallbackRequest } from '../server/support-tickets.js';

const sessionSecret = 'customer-session-secret-for-callback-tests';
const requestId = '12345678-1234-4abc-8def-1234567890ab';
process.env.SESSION_COOKIE_SECRET = sessionSecret;
const response = () => ({
  headers: {},
  setHeader(key, value) { this.headers[key] = value; },
  status(n) { this.statusCode = n; return this; },
  json(data) { this.data = data; return this; },
});
const signedCookie = cookie(signSession({ applicantId: 'APPLICANT-1', phoneVerified: true, verifiedPhone: '+19035550199' }, sessionSecret));
const request = (body = {}) => ({
  method: 'POST',
  headers: { host: 'portal.test', origin: 'https://portal.test', cookie: signedCookie },
  body,
});

function fixture({ data = requestId, error = null } = {}) {
  const calls = [];
  return {
    calls,
    handler: createHandler({
      isEnabled: () => true,
      getDb: () => ({ rpc: async (name, args) => { calls.push({ name, args }); return { data, error }; } }),
    }),
  };
}

test('callback validation accepts only supported routes, related account identifiers, and a callback window', () => {
  assert.deepEqual(validateCallbackRequest({
    source_route: 'renew-loan', loan_number: 'LN-101', preferred_callback_window: 'afternoon',
    language: 'en', customer_message: 'Please call about renewal.',
  }), {
    sourceRoute: 'renew-loan', policyNumber: null, loanNumber: 'LN-101',
    preferredCallbackWindow: 'afternoon', language: 'en', customerMessage: 'Please call about renewal.',
  });
  assert.equal(validateCallbackRequest({ source_route: 'staff', preferred_callback_window: 'anytime', language: 'es' }), null);
  assert.equal(validateCallbackRequest({ source_route: 'renew-loan', policy_number: 'POL-1', preferred_callback_window: 'anytime', language: 'es' }), null);
  assert.equal(validateCallbackRequest({ source_route: 'faq', loan_number: 'LN-1', preferred_callback_window: 'anytime', language: 'es' }), null);
  assert.equal(validateCallbackRequest({ source_route: 'faq', preferred_callback_window: 'tomorrow', language: 'es' }), null);
  assert.equal(validateCallbackRequest({ source_route: 'faq', preferred_callback_window: 'anytime', language: 'es', customer_message: 'x'.repeat(1001) }), null);
});

test('callback ticket identity and verified phone come only from the signed OTP session', async () => {
  const { calls, handler } = fixture();
  const res = response();
  await handler(request({
    source_route: 'renew-loan', loan_number: 'LN-101', preferred_callback_window: 'morning',
    language: 'es', customer_message: 'I have a question.', applicant_id: 'ATTACKER', phone_e164: '+19035550000',
  }), res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.data.referenceCode, 'GL-' + requestId.toUpperCase());
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'portal_create_callback_ticket');
  assert.deepEqual(calls[0].args, {
    p_applicant: 'APPLICANT-1',
    p_verified_phone: '+19035550199',
    p_source_route: 'renew-loan',
    p_policy_number: null,
    p_loan_number: 'LN-101',
    p_preferred_callback_window: 'morning',
    p_language: 'es',
    p_customer_message: 'I have a question.',
  });
});

test('callback creation requires same-origin, OTP verification, enabled service, valid input, and a valid database id', async () => {
  let calls = 0;
  const handler = createHandler({ isEnabled: () => true, getDb: () => { calls += 1; return { rpc: async () => ({ data: requestId, error: null }) }; } });
  const body = { source_route: 'renew-loan', loan_number: 'LN-1', preferred_callback_window: 'anytime', language: 'es' };

  const crossOrigin = response();
  const forgedOrigin = request(body);
  forgedOrigin.headers.origin = 'https://attacker.test';
  await handler(forgedOrigin, crossOrigin);
  assert.equal(crossOrigin.statusCode, 403);

  const noSession = response();
  await handler({ ...request(body), headers: { host: 'portal.test', origin: 'https://portal.test' } }, noSession);
  assert.equal(noSession.statusCode, 401);

  const disabled = response();
  await createHandler({ isEnabled: () => false })(request(body), disabled);
  assert.equal(disabled.statusCode, 503);

  const invalid = response();
  await handler(request({ ...body, source_route: '/admin' }), invalid);
  assert.equal(invalid.statusCode, 400);

  const tooLarge = response();
  await handler(request({ ...body, customer_message: 'x'.repeat(9000) }), tooLarge);
  assert.equal(tooLarge.statusCode, 413);

  const badRpc = response();
  await createHandler({ isEnabled: () => true, getDb: () => ({ rpc: async () => ({ data: null, error: null }) }) })(request(body), badRpc);
  assert.equal(badRpc.statusCode, 429);
  assert.equal(calls, 0);
});
