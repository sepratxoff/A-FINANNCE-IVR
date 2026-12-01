import { admin, enabled, setup, body, fail, method } from '../../server/http.js';
import { authorized, newToken, hashToken, FEATURES, MAGIC_LINK_DURATION_MINUTES } from '../../server/security.js';
export function createHandler({getDb=admin,isEnabled=enabled}={}) { return async function handler(req,res){
  setup(res);if(!method(req,res,'POST'))return;if(!isEnabled())return fail(res,503,'service_unavailable');
  if(!authorized(req.headers.authorization,process.env.IVR_API_SECRET))return fail(res,401,'unauthorized');
  const input=body(req);const {applicant_id,feature='home',language='es',channel='sms',ttl_minutes=MAGIC_LINK_DURATION_MINUTES}=input;
  if(typeof applicant_id!=='string'||!applicant_id.trim()||applicant_id.length>128||!FEATURES.has(feature)||!['es','en'].includes(language)||!['sms','whatsapp','qr'].includes(channel)||ttl_minutes!==MAGIC_LINK_DURATION_MINUTES)return fail(res,400,'invalid_request');
  let base;try{base=new URL(process.env.NEXT_PUBLIC_APP_URL);if(base.protocol!=='https:'||base.username||base.password)throw new Error()}catch{return fail(res,503,'service_unavailable')}
  try{const db=getDb();const token=newToken(),expires_at=new Date(Date.now()+ttl_minutes*60000).toISOString();
    const {error}=await db.from('magic_sessions').insert({applicant_id,target_feature:feature,language,channel,token_hash:hashToken(token),expires_at});if(error)throw error;
    return res.status(201).json({ok:true,url:new URL('/go/'+token,base.origin).href,expires_at});
  }catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
