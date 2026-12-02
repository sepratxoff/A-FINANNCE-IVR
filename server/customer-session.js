import {getCookie,verifySession} from './security.js';
// Identity is exclusively derived from the signed cookie, never request data.
export function customerSession(req,secret=process.env.SESSION_COOKIE_SECRET){
 return verifySession(getCookie(req.headers?.cookie),secret);
}
