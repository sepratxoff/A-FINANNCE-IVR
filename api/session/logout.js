import {setup,method,fail} from '../../server/http.js';
import {cookie} from '../../server/security.js';
export default function handler(req,res){setup(res);if(!method(req,res,'POST'))return;
 // Browsers must send a same-origin request; cross-site posts cannot clear a session.
 const origin=req.headers.origin;const host=req.headers.host;if(!origin||!host)return fail(res,403,'invalid_origin');
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.host!==host)return fail(res,403,'invalid_origin')}catch{return fail(res,403,'invalid_origin')}
 res.setHeader('Set-Cookie',cookie('',0));return res.status(200).json({ok:true});}
