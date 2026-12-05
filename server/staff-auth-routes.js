import { admin, setup, body, fail, method, sameOrigin } from './http.js';
import { clearStaffCookie, resolveStaffMember, signStaffSession, staffCookie, staffEnabled, staffUuidPattern } from './staff-auth.js';

function authConfig(env = process.env) {
  const urlValue = env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = env.STAFF_SESSION_SECRET;
  if (typeof urlValue !== 'string' || typeof publicKey !== 'string' || !publicKey.startsWith('sb_publishable_') ||
      typeof secret !== 'string' || Buffer.byteLength(secret) < 32) return null;
  try {
    const url = new URL(urlValue);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return { url, publicKey, secret };
  } catch {
    return null;
  }
}

export function createLoginHandler({ getDb = admin, isEnabled = staffEnabled, getConfig = authConfig,
  fetcher = fetch } = {}) {
  return async function login(req, res) {
    setup(res);
    if (!method(req, res, 'POST')) return;
    if (!sameOrigin(req)) return fail(res, 403, 'invalid_origin');
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');

    const input = body(req);
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !password || password.length > 256) return fail(res, 400, 'invalid_credentials');

    const config = getConfig();
    if (!config) return fail(res, 503, 'service_unavailable');

    let authData;
    try {
      const response = await fetcher(new URL('/auth/v1/token?grant_type=password', config.url), {
        method: 'POST',
        headers: { apikey: config.publicKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: typeof globalThis.AbortSignal?.timeout === 'function' ? globalThis.AbortSignal.timeout(8000) : undefined,
      });
      if (!response.ok) return fail(res, 401, 'authentication_failed');
      authData = await response.json();
    } catch {
      return fail(res, 503, 'service_unavailable');
    }

    const authUserId = authData?.user?.id;
    if (typeof authData?.access_token !== 'string' || !staffUuidPattern.test(authUserId || '')) {
      return fail(res, 401, 'authentication_failed');
    }

    try {
      const { data: staff, error } = await getDb().from('staff_members')
        .select('id,auth_user_id,display_name,role,is_active')
        .eq('auth_user_id', authUserId)
        .maybeSingle();
      if (error) throw error;
      if (!staff || staff.is_active !== true || typeof staff.display_name !== 'string' || !staff.display_name.trim()) {
        return fail(res, 401, 'authentication_failed');
      }

      const session = signStaffSession({ staffMemberId: staff.id, authUserId }, config.secret);
      res.setHeader('Set-Cookie', staffCookie(session));
      return res.status(200).json({
        ok: true,
        staff: { id: staff.id, displayName: staff.display_name, role: staff.role },
      });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export function createLogoutHandler() {
  return function logout(req, res) {
    setup(res);
    if (!method(req, res, 'POST')) return;
    if (!sameOrigin(req)) return fail(res, 403, 'invalid_origin');
    res.setHeader('Set-Cookie', clearStaffCookie());
    return res.status(200).json({ ok: true });
  };
}

export function createSessionHandler({ getDb = admin, isEnabled = staffEnabled } = {}) {
  return async function session(req, res) {
    setup(res);
    if (!method(req, res, 'GET')) return;
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');
    try {
      const staff = await resolveStaffMember(req, getDb());
      if (!staff) return res.status(200).json({ ok: true, authenticated: false });
      return res.status(200).json({
        ok: true,
        authenticated: true,
        staff: { id: staff.id, displayName: staff.display_name, role: staff.role },
      });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}
