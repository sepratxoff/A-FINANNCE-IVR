import {admin,setup,body,fail,method,sameOrigin} from '../../server/http.js';
import {otpEnabled,configuration,findUniqueApplicant,normalizePhone,otpHash} from '../../server/otp.js';
import {signSession,cookie} from '../../server/security.js';
export function createHandler({getDb=admin,isEnabled=otpEnabled,getConfig=configuration}={}){return async function handler(req,res){
 setup(res);if(!method(req,res,'POST'))return;if(!isEnabled())return fail(res,503,'service_unavailable');if(!sameOrigin(req))return fail(res,403,'invalid_origin');
 const input=body(req),phone=normalizePhone(input.phone),code=input.code;
 if(!phone||typeof code!=='string'||!/^\d{6}$/.test(code))return fail(res,400,'invalid_code');
 try{const config=getConfig(),db=getDb(),hash=otpHash(phone,code,config.secret);
  const {data:verified,error}=await db.rpc('portal_verify_otp',{p_phone:phone,p_hash:hash});if(error)throw error;
  if(verified!==true)return fail(res,400,'invalid_code');
  const applicantId=await findUniqueApplicant(db,phone);if(!applicantId)return fail(res,400,'invalid_code');
  const session=signSession({applicantId,phoneVerified:true,verifiedPhone:phone},process.env.SESSION_COOKIE_SECRET);res.setHeader('Set-Cookie',cookie(session));return res.status(200).json({ok:true});
 }catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
