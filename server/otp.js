import {randomInt} from 'node:crypto';
import {normalizePhone,otpHash} from './security.js';

export function otpEnabled(){return process.env.GREENLITE_ENABLE_CUSTOMER_API==='true'&&process.env.GREENLITE_ENABLE_PHONE_OTP==='true';}
export function configuration(){
 const {OTP_HASH_SECRET:secret,TWILIO_ACCOUNT_SID:sid,TWILIO_AUTH_TOKEN:token,TWILIO_FROM_NUMBER:from,SESSION_COOKIE_SECRET:sessionSecret}=process.env;
 if(!secret||Buffer.byteLength(secret)<32||!sessionSecret||Buffer.byteLength(sessionSecret)<32||!/^AC[0-9a-f]{32}$/i.test(sid||'')||!token||!/^\+1\d{10}$/.test(from||''))throw Error('unavailable');
 return {secret,sid,token,from};
}
export function generateCode(){return String(randomInt(0,1000000)).padStart(6,'0')}
// Never silently select an account when multiple applicants share a phone.
export async function findUniqueApplicant(db,phone){
 const [phones,loans]=await Promise.all([
  db.from('applicant_phones').select('applicant_id').eq('phone_e164',phone).limit(1000),
  db.from('loans').select('applicant_id').eq('phone_e164',phone).limit(1000)
 ]);
 if(phones.error||loans.error)throw Error('lookup');
 // Reaching the page limit is ambiguous; fail closed instead of missing a match.
 if(phones.data.length>=1000||loans.data.length>=1000)return null;
 const ids=new Set([...phones.data,...loans.data].map(x=>x.applicant_id).filter(x=>typeof x==='string'&&x));
 return ids.size===1?[...ids][0]:null;
}
export async function sendSms(config,phone,code,lang,fetcher=fetch){
 const message=lang==='en'?`Greenlite: Your verification code is ${code}. It expires in 10 minutes. Do not share it.`:`Greenlite: Su código de verificación es ${code}. Vence en 10 minutos. No lo comparta.`;
 const response=await fetcher(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.sid)}/Messages.json`,{method:'POST',headers:{Authorization:'Basic '+Buffer.from(config.sid+':'+config.token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({From:config.from,To:phone,Body:message})});
 if(!response.ok)throw Error('sms unavailable');
}
export {normalizePhone,otpHash};
