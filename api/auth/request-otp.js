import { admin, setup, body, fail, method, sameOrigin } from '../../server/http.js';
import { otpEnabled, configuration, generateCode, findUniqueApplicant, sendSms, normalizePhone, otpHash, clientIp, otpIpHash } from '../../server/otp.js';

export function createHandler({ getDb = admin, isEnabled = otpEnabled, getConfig = configuration,
  send = sendSms, makeCode = generateCode, getClientIp = clientIp } = {}) {
  return async function handler(req, res) {
    setup(res);
    if (!method(req, res, 'POST')) return;
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');
    if (!sameOrigin(req)) return fail(res, 403, 'invalid_origin');
    const input = body(req);
    const phone = normalizePhone(input.phone);
    const lang = input.lang === 'en' ? 'en' : 'es';
    if (!phone) return fail(res, 400, 'invalid_phone');

    try {
      const config = getConfig();
      const ip = getClientIp(req);
      if (!ip) return fail(res, 503, 'service_unavailable');
      const db = getDb();
      const ipLimit = await db.rpc('portal_reserve_otp_ip', { p_ip_hash: otpIpHash(ip, config.secret) });
      if (ipLimit.error) throw ipLimit.error;
      if (ipLimit.data !== true) return res.status(200).json({ ok: true });

      const code = makeCode();
      const hash = otpHash(phone, code, config.secret);
      const { data: issued, error } = await db.rpc('portal_issue_otp', { p_phone: phone, p_hash: hash });
      if (error) throw error;
      if (issued === true && await findUniqueApplicant(db, phone)) {
        const smsLimit = await db.rpc('portal_reserve_otp_sms', { p_daily_limit: config.dailySmsLimit });
        if (smsLimit.error) throw smsLimit.error;
        if (smsLimit.data === true) await send(config, phone, code, lang);
      }
      // Unknown/shared numbers, rate limits and exhausted daily SMS budget share this response.
      return res.status(200).json({ ok: true });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export default createHandler();
