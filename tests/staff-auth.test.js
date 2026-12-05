import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoginHandler as createHandler, createSessionHandler } from '../server/staff-auth-routes.js';
import staffApiHandler from '../api/staff/[...path].js';
import { getCookie } from '../server/security.js';
import {
  clearStaffCookie,
  resolveStaffMember,
  signStaffSession,
  staffCookie,
  STAFF_SESSION_COOKIE,
  STAFF_SESSION_DURATION_SECONDS,
  verifyStaffSession,
} from '../server/staff-auth.js';

const secret = 'staff-session-secret-for-tests-more-than-32-bytes';
const staffId = '12345678-1234-4abc-8def-1234567890ab';
const authUserId = '87654321-4321-4abc-8def-abcdef123456';
const response = () => ({
  headers: {},
  setHeader(key, value) { this.headers[key] = value; },
  status(n) { this.statusCode = n; return this; },
  json(data) { this.data = data; return this; },
});
const request = (body = {}) => ({
  method: 'POST',
  headers: { host: 'portal.test', origin: 'https://portal.test' },
  body,
});

function staffDb(member = { id: staffId, auth_user_id: authUserId, display_name: 'Taylor Agent', role: 'staff', is_active: true }) {
  const calls = [];
  const query = {
    select(columns) { calls.push(['select', columns]); return this; },
    eq(column, value) { calls.push(['eq', column, value]); return this; },
    async maybeSingle() { return { data: member, error: null }; },
  };
  return { calls, from(name) { calls.push(['from', name]); return query; } };
}

test('staff sessions are typed, fixed-expiry, tamper resistant, and use a separate secure cookie', () => {
  const now = 1_800_000_000_000;
  const signed = signStaffSession({ staffMemberId: staffId, authUserId }, secret, now);
  const valid = verifyStaffSession(signed, secret, now);
  assert.equal(valid.staffMemberId, staffId);
  assert.equal(valid.authUserId, authUserId);
  assert.equal(valid.exp, Math.floor(now / 1000) + STAFF_SESSION_DURATION_SECONDS);
  assert.equal(verifyStaffSession(signed + 'x', secret, now), null);
  assert.equal(verifyStaffSession(signed, secret, now + STAFF_SESSION_DURATION_SECONDS * 1000), null);
  assert.throws(() => signStaffSession({ staffMemberId: 'not-a-uuid', authUserId }, secret), /Invalid staff session/);
  assert.match(staffCookie(signed), new RegExp(`^${STAFF_SESSION_COOKIE}=`));
  assert.match(staffCookie(signed), /HttpOnly; Secure; SameSite=Strict; Max-Age=28800/);
  assert.match(clearStaffCookie(), /Max-Age=0/);
});

test('staff session is checked against the current active allowlist on every request', async () => {
  process.env.STAFF_SESSION_SECRET = secret;
  const token = signStaffSession({ staffMemberId: staffId, authUserId }, secret);
  const req = { headers: { cookie: staffCookie(token) } };
  const activeDb = staffDb();
  const member = await resolveStaffMember(req, activeDb);
  assert.equal(member.display_name, 'Taylor Agent');
  assert.equal(activeDb.calls[0][1], 'staff_members');

  const inactive = await resolveStaffMember(req, staffDb({ id: staffId, auth_user_id: authUserId, display_name: 'Taylor Agent', role: 'staff', is_active: false }));
  assert.equal(inactive, null);
  assert.equal(await resolveStaffMember({ headers: {} }, staffDb()), null);
});

test('staff login delegates passwords to Supabase Auth and only issues a cookie for an active invited member', async () => {
  const db = staffDb();
  let authRequest;
  const handler = createHandler({
    isEnabled: () => true,
    getConfig: () => ({ url: new URL('https://project.supabase.co'), publicKey: 'sb_publishable_test', secret }),
    getDb: () => db,
    fetcher: async (url, options) => {
      authRequest = { url: String(url), options };
      return { ok: true, json: async () => ({ access_token: 'provider-token', user: { id: authUserId } }) };
    },
  });
  const res = response();
  await handler(request({ email: '  TAYLOR@EXAMPLE.COM ', password: 'not-stored-password' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(authRequest.url, 'https://project.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(authRequest.options.headers.apikey, 'sb_publishable_test');
  assert.deepEqual(JSON.parse(authRequest.options.body), { email: 'taylor@example.com', password: 'not-stored-password' });
  assert.match(res.headers['Set-Cookie'], /^gl_staff_session=/);
  assert.match(res.headers['Set-Cookie'], /HttpOnly; Secure; SameSite=Strict/);
  assert.deepEqual(res.data.staff, { id: staffId, displayName: 'Taylor Agent', role: 'staff' });
  const sessionToken = getCookie(res.headers['Set-Cookie'], STAFF_SESSION_COOKIE);
  assert.equal(verifyStaffSession(sessionToken, secret).staffMemberId, staffId);
});

test('invalid credentials, non-staff users, cross-origin requests, and disabled access do not create a session', async () => {
  let dbCalls = 0;
  const base = {
    isEnabled: () => true,
    getConfig: () => ({ url: new URL('https://project.supabase.co'), publicKey: 'sb_publishable_test', secret }),
    getDb: () => { dbCalls += 1; return staffDb({ id: staffId, auth_user_id: authUserId, display_name: 'Taylor Agent', role: 'staff', is_active: false }); },
    fetcher: async () => ({ ok: true, json: async () => ({ access_token: 'provider-token', user: { id: authUserId } }) }),
  };
  const inactive = response();
  await createHandler(base)(request({ email: 'staff@example.com', password: 'password' }), inactive);
  assert.equal(inactive.statusCode, 401);
  assert.equal(inactive.headers['Set-Cookie'], undefined);

  const wrongPassword = response();
  await createHandler({ ...base, fetcher: async () => ({ ok: false }) })(request({ email: 'staff@example.com', password: 'wrong' }), wrongPassword);
  assert.equal(wrongPassword.statusCode, 401);
  assert.equal(wrongPassword.headers['Set-Cookie'], undefined);

  const crossOrigin = response();
  const badOrigin = request({ email: 'staff@example.com', password: 'password' });
  badOrigin.headers.origin = 'https://other.test';
  await createHandler(base)(badOrigin, crossOrigin);
  assert.equal(crossOrigin.statusCode, 403);

  const disabled = response();
  await createHandler({ ...base, isEnabled: () => false })(request({ email: 'staff@example.com', password: 'password' }), disabled);
  assert.equal(disabled.statusCode, 503);
  assert.equal(dbCalls, 1);
});

test('staff session endpoint returns only the authorized staff identity', async () => {
  process.env.STAFF_SESSION_SECRET = secret;
  const signed = signStaffSession({ staffMemberId: staffId, authUserId }, secret);
  const handler = createSessionHandler({ isEnabled: () => true, getDb: () => staffDb() });
  const res = response();
  await handler({ method: 'GET', headers: { cookie: staffCookie(signed) } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.data.staff, { id: staffId, displayName: 'Taylor Agent', role: 'staff' });
  assert.equal(res.data.authenticated, true);
});

test('staff catch-all routes preserve the existing auth endpoints', async () => {
  const res = response();
  await staffApiHandler({
    method: 'POST',
    url: '/not-the-route',
    query: { path: ['auth', 'logout'] },
    headers: { host: 'portal.test', origin: 'https://portal.test' },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['Set-Cookie'], /^gl_staff_session=/);

  const missing = response();
  await staffApiHandler({ method: 'GET', url: '/api/staff/unknown', headers: { host: 'portal.test' } }, missing);
  assert.equal(missing.statusCode, 404);
});
