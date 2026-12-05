import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler as requestOtp } from '../api/auth/request-otp.js';
import { createHandler as verifyOtp } from '../api/auth/verify-otp.js';
import { clientIp, findUniqueApplicant, otpHash, otpIpHash, sendSms } from '../server/otp.js';
import { verifySession } from '../server/security.js';

const secret = 'a-long-test-only-secret-with-over-32-characters';
const config = { secret, sid: 'AC' + 'a'.repeat(32), token: 'test', from: '+19035551234', dailySmsLimit: 20 };
const res = () => ({
  headers: {},
  setHeader(key, value) { this.headers[key] = value; },
  status(n) { this.statusCode = n; return this; },
  json(data) { this.data = data; return this; },
});
function mockDb(phones = [], loans = [], verdict = true, smsVerdict = verdict) {
  return {
    calls: [],
    from(table) {
      return { select() { return { eq() { return { limit: async () => ({ data: table === 'applicant_phones' ? phones : loans, error: null }) }; } }; } };
    },
    async rpc(fn, args) {
      this.calls.push({ fn, args });
      const data = fn === 'portal_reserve_otp_sms' ? smsVerdict : verdict;
      return { data, error: null };
    },
  };
}
const request = {
  method: 'POST',
  headers: { origin: 'https://example.com', host: 'example.com' },
  body: { phone: '(903) 555-1234', lang: 'es' },
};
const requestFactory = (db, overrides = {}) => requestOtp({
  isEnabled: () => true,
  getConfig: () => config,
  getDb: () => db,
  getClientIp: () => '203.0.113.10',
  makeCode: () => '123456',
  send: async () => {},
  ...overrides,
});

test('OTP hashes bind the phone, IP bucket and secret', () => {
  assert.notEqual(otpHash('+19035551234', '123456', secret), otpHash('+19035551235', '123456', secret));
  assert.notEqual(otpIpHash('203.0.113.10', secret), otpIpHash('203.0.113.11', secret));
  assert.throws(() => otpHash('+19035551234', '123456', 'weak'));
  assert.throws(() => otpIpHash('203.0.113.10', 'weak'));
});

test('client IP extraction trusts Vercel x-real-ip only and validates the address', () => {
  assert.equal(clientIp({ headers: { 'x-real-ip': '2001:db8::1' } }, true), '2001:db8::1');
  assert.equal(clientIp({ headers: { 'x-real-ip': '203.0.113.1, 198.51.100.2' } }, true), null);
  assert.equal(clientIp({ headers: { 'x-forwarded-for': '203.0.113.1' }, socket: { remoteAddress: '192.0.2.3' } }, false), '192.0.2.3');
  assert.equal(clientIp({ headers: { 'x-real-ip': '203.0.113.1' } }, false), null);
});

test('ambiguous or absent phone matches fail closed', async () => {
  assert.equal(await findUniqueApplicant(mockDb([{ applicant_id: 'a' }, { applicant_id: 'a' }], []), '+19035551234'), 'a');
  assert.equal(await findUniqueApplicant(mockDb([{ applicant_id: 'a' }], [{ applicant_id: 'b' }]), '+19035551234'), null);
  assert.equal(await findUniqueApplicant(mockDb([], []), '+19035551234'), null);
});

test('OTP issuance hides account existence and limits SMS by verified source IP and daily budget', async () => {
  let sent = 0;
  const known = mockDb([{ applicant_id: 'a' }], []);
  const unknown = mockDb([], []);
  const send = async () => { sent += 1; };
  let response = res();
  await requestFactory(known, { send })(request, response);
  assert.deepEqual(response.data, { ok: true });
  assert.equal(sent, 1);
  const issue = known.calls.find((call) => call.fn === 'portal_issue_otp');
  assert.match(issue.args.p_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(issue.args.p_hash, '123456');
  assert.match(known.calls[0].args.p_ip_hash, /^[a-f0-9]{64}$/);
  assert.equal(known.calls.find((call) => call.fn === 'portal_reserve_otp_sms').args.p_daily_limit, 20);

  response = res();
  await requestFactory(unknown, { send })(request, response);
  assert.deepEqual(response.data, { ok: true });
  assert.equal(sent, 1);

  const exhausted = mockDb([{ applicant_id: 'a' }], [], true, false);
  response = res();
  await requestFactory(exhausted, { send })(request, response);
  assert.deepEqual(response.data, { ok: true });
  assert.equal(sent, 1);
});

test('OTP request does not send for IP-limited or shared-number attempts', async () => {
  let sent = 0;
  const rateLimited = mockDb([], [], false);
  const shared = mockDb([{ applicant_id: 'a' }, { applicant_id: 'b' }], []);
  for (const db of [rateLimited, shared]) {
    const response = res();
    await requestFactory(db, { send: async () => { sent += 1; } })(request, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.data, { ok: true });
  }
  assert.equal(sent, 0);
});

test('OTP issuance fails closed when the trusted source IP or database rate limit is unavailable', async () => {
  let response = res();
  await requestFactory(mockDb([{ applicant_id: 'a' }], []), { getClientIp: () => null })(request, response);
  assert.equal(response.statusCode, 503);
  response = res();
  const failedDb = mockDb([{ applicant_id: 'a' }], []);
  failedDb.rpc = async () => ({ data: null, error: new Error('unavailable') });
  await requestFactory(failedDb)(request, response);
  assert.equal(response.statusCode, 503);
});

test('verification marks its signed session as OTP-verified only after a unique match', async () => {
  process.env.SESSION_COOKIE_SECRET = secret;
  const req = { ...request, body: { phone: '9035551234', code: '123456' } };
  let response = res();
  await verifyOtp({ isEnabled: () => true, getConfig: () => config, getDb: () => mockDb([{ applicant_id: 'a' }], []) })(req, response);
  assert.deepEqual(response.data, { ok: true });
  assert.match(response.headers['Set-Cookie'], /HttpOnly; Secure; SameSite=Lax/);
  const token = response.headers['Set-Cookie'].split(';')[0].split('=')[1];
  const session = verifySession(token, secret);
  assert.equal(session.applicantId, 'a');
  assert.equal(session.phoneVerified, true);
  assert.equal(session.verifiedPhone, '+19035551234');

  response = res();
  await verifyOtp({ isEnabled: () => true, getConfig: () => config, getDb: () => mockDb([{ applicant_id: 'a' }, { applicant_id: 'b' }], []) })(req, response);
  assert.equal(response.statusCode, 400);
  assert.equal(response.headers['Set-Cookie'], undefined);
});

test('phone endpoints reject cross-origin requests and disabled service', async () => {
  let response = res();
  await requestFactory(mockDb())({ ...request, headers: { host: 'example.com', origin: 'https://attacker.test' } }, response);
  assert.equal(response.statusCode, 403);
  response = res();
  await requestOtp({ isEnabled: () => false })(request, response);
  assert.equal(response.statusCode, 503);
});

test('SMS transport uses the configured sender and never puts credentials in the URL', async () => {
  let args;
  await sendSms(config, '+19035551234', '123456', 'es', async (...callArgs) => { args = callArgs; return { ok: true }; });
  assert.equal(new URL(args[0]).hostname, 'api.twilio.com');
  assert.ok(!args[0].includes(config.token));
  assert.match(args[1].body.get('Body'), /123456/);
});
