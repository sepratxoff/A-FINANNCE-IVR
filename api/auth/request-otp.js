import {admin,setup,body,fail,method,sameOrigin} from '../../server/http.js';
import {otpEnabled,configuration,generateCode,findUniqueApplicant,sendSms,normalizePhone,otpHash} from '../../server/otp.js';
export function createHandler({getDb=admin,isEnabled=otpEnabled,getConfig=configuration,send=sendSms,makeCode=generateCode}={}){return async function handler(req,res){
 setup(res);if(!method(req,res,'POST'))return;if(!isEnabled())return fail(res,503,'service_unavailable');if(!sameOrigin(req))return fail(res,403,'invalid_origin');
 const input=body(req),phone=normalizePhone(input.phone),lang=input.lang==='en'?'en':'es';if(!phone)return fail(res,400,'invalid_phone');
 try{const config=getConfig(),db=getDb(),code=makeCode(),hash=otpHash(phone,code,config.secret);
  const {data:issued,error}=await db.rpc('portal_issue_otp',{p_phone:phone,p_hash:hash});if(error)throw error;
  if(issued===true&&await findUniqueApplicant(db,phone))await send(config,phone,code,lang);
  // The same response is used for unknown/shared numbers and rate-limited requests.
  return res.status(200).json({ok:true});
 }catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
