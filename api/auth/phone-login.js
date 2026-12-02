import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {admin,enabled,setup,method,body,sameOrigin} from '../../server/http.js';
import {normalizePhone,signSession,cookie} from '../../server/security.js';
import {matchCustomer} from '../../server/customer-match.js';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function clientIp(req) {
  // Only trust headers on Vercel; its edge overwrites x-real-ip. Do not deploy
  // behind a custom trusted proxy without reviewing this assumption.
  if (process.env.VERCEL !== '1') return null;
  const ip=req.headers?.['x-real-ip'];
  if(typeof ip!=='string'||!isIP(ip))return null;
  if(isIP(ip)===6) { try {return new URL(`http://[${ip}]/`).hostname.slice(1,-1)}catch{return null} }
  return ip;
}
function identifierHash(secret,type,value){return createHmac('sha256',secret).update(`greenlite-login-v1\0${type}\0${value}`).digest('hex')}

// Remains off by default. Enable only after the rate-limit RPCs are reviewed and tested.
export function createHandler({getDb=admin,isEnabled=()=>enabled()&&process.env.GREENLITE_ENABLE_PHONE_LOGIN==='true',getIp=clientIp,matcher=matchCustomer,wait=pause,now=Date.now}={}){
 return async function handler(req,res){
  setup(res);if(!method(req,res,'POST'))return;
  if(!sameOrigin(req))return res.status(403).json({ok:false,error:'invalid_origin'});
  if(!isEnabled())return res.status(503).json({ok:false,error:'service_unavailable'});
  const started=now();
  const finish=async(status,data)=>{await wait(Math.max(0,400-(now()-started)));return res.status(status).json(data)};
  const generic=()=>finish(400,{ok:false,error:'verification_failed'});
  const secret=process.env.LOGIN_ATTEMPT_HASH_SECRET,ip=getIp(req);
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32||!ip)return finish(503,{ok:false,error:'service_unavailable'});
  try{signSession({applicantId:'configuration-check'},process.env.SESSION_COOKIE_SECRET)}catch{return finish(503,{ok:false,error:'service_unavailable'})}
  const input=body(req),phone=normalizePhone(input.phone);
  try{
   const db=getDb();
   const reserved=await db.rpc('reserve_login_attempt',{p_phone_hash:identifierHash(secret,'phone',phone||'invalid'),p_ip_hash:identifierHash(secret,'ip',ip)});
   if(reserved.error)throw Error('rate_unavailable');
   if(reserved.data===null)return generic();
   if(!Number.isSafeInteger(reserved.data)||reserved.data<=0)throw Error('rate_unavailable');
   let match=null;
   if(phone) match=await matcher(db,phone,input.lastName);
   // Future identity verification extension point goes here, before session issuance.
   const complete=await db.rpc('complete_login_attempt',{p_id:reserved.data,p_success:!!match});
   if(complete.error)throw Error('rate_unavailable');
   if(!match)return generic();
   const token=signSession({applicantId:match.applicantId},process.env.SESSION_COOKIE_SECRET);
   res.setHeader('Set-Cookie',cookie(token));
   return finish(200,{ok:true});
  }catch{return finish(503,{ok:false,error:'service_unavailable'})}
 };
}
export default createHandler();
