import { admin, enabled, setup, body, fail, method } from '../../server/http.js';
import { authorized, normalizePhone } from '../../server/security.js';
export function createHandler({getDb=admin,isEnabled=enabled}={}) {return async function handler(req,res){
 setup(res);if(!method(req,res,'POST'))return;if(!isEnabled())return fail(res,503,'service_unavailable');
 if(!authorized(req.headers.authorization,process.env.IVR_API_SECRET))return fail(res,401,'unauthorized');
 const input=body(req);const phone=normalizePhone(input.phone);if(!phone)return fail(res,400,'invalid_phone');
 let zip=null;if(input.zip!==undefined&&input.zip!==null&&input.zip!==''){if(typeof input.zip!=='string'||!/^\d{5}$/.test(input.zip.trim()))return fail(res,400,'invalid_zip');zip=input.zip.trim()}
 try{const {data,error}=await getDb().rpc('lookup_caller_by_phone',{p_phone:phone,p_zip:zip});if(error)throw error;return res.status(200).json(data)}catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
