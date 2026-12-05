import { createHmac, randomInt } from 'node:crypto';
import { isIP } from 'node:net';
import { normalizePhone, otpHash } from './security.js';

const accountPattern = /^AC[0-9a-f]{32}$/i;

export function otpEnabled() {
  return process.env.GREENLITE_ENABLE_CUSTOMER_API === 'true' &&
    process.env.GREENLITE_ENABLE_PHONE_OTP === 'true';
}

export function configuration(env = process.env) {
  const { OTP_HASH_SECRET: secret, TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token,
    TWILIO_FROM_NUMBER: from, SESSION_COOKIE_SECRET: sessionSecret } = env;
  const dailySmsLimit = Number(env.OTP_DAILY_SMS_LIMIT);
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32 ||
      typeof sessionSecret !== 'string' || Buffer.byteLength(sessionSecret) < 32 ||
      !accountPattern.test(sid || '') || typeof token !== 'string' || !token ||
      !/^\+1\d{10}$/.test(from || '') || !Number.isSafeInteger(dailySmsLimit) ||
      dailySmsLimit < 1 || dailySmsLimit > 100000) throw Error('unavailable');
  return { secret, sid, token, from, dailySmsLimit };
}

export function clientIp(req, vercel = process.env.VERCEL === '1') {
  const candidate = vercel
    ? req.headers?.['x-real-ip']
    : req.socket?.remoteAddress || req.connection?.remoteAddress;
  if (typeof candidate !== 'string' || !isIP(candidate)) return null;
  return candidate;
}

export function otpIpHash(ip, secret) {
  if (typeof ip !== 'string' || !isIP(ip) || typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('OTP rate limit unavailable');
  }
  return createHmac('sha256', secret).update('greenlite-otp-ip-v1\0' + ip).digest('hex');
}

export function generateCode() {
  return String(randomInt(0, 1000000)).padStart(6, '0');
}

// Never silently select an account when multiple applicants share a phone.
export async function findUniqueApplicant(db, phone) {
  const [phones, loans] = await Promise.all([
    db.from('applicant_phones').select('applicant_id').eq('phone_e164', phone).limit(1000),
    db.from('loans').select('applicant_id').eq('phone_e164', phone).limit(1000),
  ]);
  if (phones.error || loans.error) throw Error('lookup');
  // Reaching the page limit is ambiguous; fail closed instead of missing a match.
  if (phones.data.length >= 1000 || loans.data.length >= 1000) return null;
  const ids = new Set([...phones.data, ...loans.data]
    .map((record) => record.applicant_id)
    .filter((id) => typeof id === 'string' && id));
  return ids.size === 1 ? [...ids][0] : null;
}

export async function sendSms(config, phone, code, lang, fetcher = fetch) {
  const message = lang === 'en'
    ? `Greenlite: Your verification code is ${code}. It expires in 10 minutes. Do not share it.`
    : `Greenlite: Su código de verificación es ${code}. Vence en 10 minutos. No lo comparta.`;
  const response = await fetcher(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.sid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(config.sid + ':' + config.token).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ From: config.from, To: phone, Body: message }),
      signal: typeof globalThis.AbortSignal?.timeout === 'function' ? globalThis.AbortSignal.timeout(8000) : undefined,
    }
  );
  if (!response.ok) throw Error('sms unavailable');
}

export { normalizePhone, otpHash };
