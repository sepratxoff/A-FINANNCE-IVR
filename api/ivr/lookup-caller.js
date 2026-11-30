import { admin, enabled, setup, body, fail, method } from '../../server/http.js';
import { authorized, normalizePhone } from '../../server/security.js';
export function createHandler({getDb=admin,isEnabled=enabled}={}) {return async function handler(req,res){
 setup(res);if(!method(req,res,'POST'))return;if(!isEnabled())return fail(res,503,'service_unavailable');
 if(!authorized(req.headers.authorization,process.env.IVR_API_SECRET))return fail(res,401,'unauthorized');
 const phone=normalizePhone(body(req).phone);if(!phone)return fail(res,400,'invalid_phone');
 try{const {data,error}=await getDb().rpc('lookup_caller_by_phone',{p_phone:phone});if(error)throw error;return res.status(200).json(data)}catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
