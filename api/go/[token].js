import {admin,enabled,setup,fail,method} from '../../server/http.js';
import {hashToken,signSession,cookie,FEATURES} from '../../server/security.js';
export function createHandler({getDb=admin,isEnabled=enabled}={}) {return async function handler(req,res){
 setup(res);if(!method(req,res,'GET'))return;
 // Avoid consuming a one-time token for explicit browser or messaging prefetches.
 // Other scanners may omit these headers; this does not guarantee scanner protection.
 const purpose=[req.headers?.purpose,req.headers?.['sec-purpose'],req.headers?.['x-purpose']].filter(x=>typeof x==='string').join(' ').toLowerCase();
 if(purpose.includes('prefetch')||purpose.includes('preview'))return res.status(204).end();
 if(!isEnabled())return fail(res,503,'service_unavailable');
 const token=req.query?.token;if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return res.redirect(302,'/expired-link');
 // Validate the signing configuration before consuming a one-time link.
 try { signSession({applicantId:'configuration-check'},process.env.SESSION_COOKIE_SECRET) } catch{return fail(res,503,'service_unavailable')}
 try{const db=getDb();const now=new Date().toISOString();
   // Conditional UPDATE is atomic: only one request can consume an unexpired link.
   const {data,error}=await db.from('magic_sessions').update({used_at:now}).eq('token_hash',hashToken(token)).is('used_at',null).gt('expires_at',now).select('applicant_id,target_feature,language').maybeSingle();
   if(error)throw error;if(!data||!FEATURES.has(data.target_feature)||!['en','es'].includes(data.language))return res.redirect(302,'/expired-link');
   const session=signSession({applicantId:data.applicant_id},process.env.SESSION_COOKIE_SECRET);res.setHeader('Set-Cookie',cookie(session));
   return res.redirect(302,(data.target_feature==='home'?'/':'/'+data.target_feature)+'?lang='+data.language);
 }catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
