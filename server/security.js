import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_DURATION_SECONDS = 30 * 60;
export const MAGIC_LINK_DURATION_MINUTES = 30;
export const FEATURES = new Set(['home','pay-insurance','renew-loan','pay-loan','apply-loan','faq','change-insurance','insurance-card']);
export function normalizePhone(value) {
  if (typeof value !== 'string' || !/^[+\d\s().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return '+1' + digits;
  if (digits.length === 11 && digits.startsWith('1')) return '+' + digits;
  return null;
}
export const hashToken = value => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
function safeEqual(a,b) { const x=Buffer.from(a), y=Buffer.from(b); return x.length===y.length && timingSafeEqual(x,y); }
export function authorized(header, secret) {
  if (typeof secret !== 'string' || secret.length < 32 || typeof header !== 'string') return false;
  return safeEqual(header, 'Bearer '+secret);
}
function sessionKey(secret) { if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('Session signing unavailable'); return secret; }
export function signSession(data, secret, now=Date.now()) {
  const key=sessionKey(secret);
  if (typeof data.applicantId !== 'string' || !data.applicantId || data.applicantId.length>128) throw new Error('Invalid session');
  const payloadData={v:2,applicantId:data.applicantId,exp:Math.floor(now/1000)+SESSION_DURATION_SECONDS};
  if (data.phoneVerified === true) {
    if (typeof data.verifiedPhone !== 'string' || !/^\+1\d{10}$/.test(data.verifiedPhone)) throw new Error('Invalid verified phone');
    payloadData.phoneVerified=true;
    payloadData.verifiedPhone=data.verifiedPhone;
  }
  const payload=Buffer.from(JSON.stringify(payloadData)).toString('base64url');
  return payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');
}
export function verifySession(cookie,secret,now=Date.now()) {
  try { const key=sessionKey(secret); if(typeof cookie!=='string'||cookie.length>2048)return null;
    const parts=cookie.split('.'); if(parts.length!==2||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
    const expected=createHmac('sha256',key).update(parts[0]).digest('base64url'); if(!safeEqual(parts[1],expected))return null;
    const data=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
    if(data.v!==2||typeof data.applicantId!=='string'||!data.applicantId||data.applicantId.length>128||!Number.isSafeInteger(data.exp)||data.exp<=Math.floor(now/1000))return null;
    if(data.phoneVerified!==undefined&&data.phoneVerified!==true)return null;
    if(data.phoneVerified===true&&(typeof data.verifiedPhone!=='string'||!/^\+1\d{10}$/.test(data.verifiedPhone)))return null;
    return data;
  } catch { return null; }
}
export function getCookie(header,name='gl_session') {
  if(typeof header!=='string')return null; const matches=header.split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  return matches.length===1?matches[0].slice(name.length+1):null;
}
export function cookie(value,maxAge=SESSION_DURATION_SECONDS) { return `gl_session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`; }
export function otpHash(phone, code, secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret)<32 || !normalizePhone(phone) || !/^\d{6}$/.test(code)) throw new Error('OTP configuration unavailable');
  return createHmac('sha256', secret).update('greenlite-otp-v1\0'+phone+'\0'+code).digest('hex');
}
