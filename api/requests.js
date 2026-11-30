import {admin,enabled,setup,body,fail,method,sameOrigin} from '../server/http.js';
import {verifySession,getCookie} from '../server/security.js';
import {validateServiceRequest} from '../server/requests.js';
export function createHandler({getDb=admin,isEnabled=()=>enabled()&&process.env.GREENLITE_ENABLE_SERVICE_REQUESTS==='true'}={}){return async function handler(req,res){
 setup(res);if(!method(req,res,'POST'))return;if(!isEnabled())return fail(res,503,'service_unavailable');
 if(!sameOrigin(req))return fail(res,403,'invalid_origin');
 const session=verifySession(getCookie(req.headers.cookie),process.env.SESSION_COOKIE_SECRET);if(!session)return fail(res,401,'authentication_required');
 const request=validateServiceRequest(body(req));if(!request)return fail(res,400,'invalid_request');
 try{const {data,error}=await getDb().rpc('portal_create_service_request',{p_applicant:session.applicantId,p_type:request.type,p_language:request.language,p_policy:request.policy,p_payload:request.payload});if(error)throw error;
  if(typeof data!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data))return fail(res,429,'request_unavailable');
  return res.status(201).json({ok:true,referenceCode:'GL-'+data.toUpperCase()});
 }catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
