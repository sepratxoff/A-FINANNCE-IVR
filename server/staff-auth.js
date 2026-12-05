import { createHmac, timingSafeEqual } from 'node:crypto';
import { getCookie } from './security.js';

export const STAFF_SESSION_COOKIE = 'gl_staff_session';
export const STAFF_SESSION_DURATION_SECONDS = 8 * 60 * 60;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sessionKey(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('Staff session signing unavailable');
  }
  return secret;
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signStaffSession(data, secret, now = Date.now()) {
  const key = sessionKey(secret);
  if (!data || !uuidPattern.test(data.staffMemberId || '') || !uuidPattern.test(data.authUserId || '')) {
    throw new Error('Invalid staff session');
  }
  const payload = Buffer.from(JSON.stringify({
    v: 1,
    staffMemberId: data.staffMemberId,
    authUserId: data.authUserId,
    exp: Math.floor(now / 1000) + STAFF_SESSION_DURATION_SECONDS,
  })).toString('base64url');
  return payload + '.' + createHmac('sha256', key).update(payload).digest('base64url');
}

export function verifyStaffSession(token, secret, now = Date.now()) {
  try {
    const key = sessionKey(secret);
    if (typeof token !== 'string' || token.length > 2048) return null;
    const parts = token.split('.');
    if (parts.length !== 2 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return null;
    const expected = createHmac('sha256', key).update(parts[0]).digest('base64url');
    if (!safeEqual(parts[1], expected)) return null;
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (data.v !== 1 || !uuidPattern.test(data.staffMemberId || '') || !uuidPattern.test(data.authUserId || '') ||
        !Number.isSafeInteger(data.exp) || data.exp <= Math.floor(now / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

export function staffCookie(value, maxAge = STAFF_SESSION_DURATION_SECONDS) {
  return `${STAFF_SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function clearStaffCookie() {
  return staffCookie('', 0);
}

export async function resolveStaffMember(req, db, secret = process.env.STAFF_SESSION_SECRET) {
  const token = getCookie(req?.headers?.cookie, STAFF_SESSION_COOKIE);
  const session = verifyStaffSession(token, secret);
  if (!session) return null;

  const { data, error } = await db.from('staff_members')
    .select('id,auth_user_id,display_name,role,is_active')
    .eq('id', session.staffMemberId)
    .eq('auth_user_id', session.authUserId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.is_active !== true) return null;
  return data;
}

export function staffEnabled(env = process.env) {
  return env.GREENLITE_ENABLE_CUSTOMER_API === 'true' &&
    env.GREENLITE_ENABLE_SERVICE_REQUESTS === 'true' &&
    env.GREENLITE_ENABLE_STAFF_QUEUE === 'true';
}

export { uuidPattern as staffUuidPattern };
