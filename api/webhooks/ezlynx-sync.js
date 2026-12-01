import { timingSafeEqual } from 'node:crypto';
import { setup, method, fail } from '../../server/http.js';

// Imports are deliberately disabled until the real report and database mappings
// have been validated against a private staging database.
export function createHandler({getSecret=()=>process.env.EZLYNX_WEBHOOK_SECRET}={}) {
 return async function handler(req,res) {
  setup(res);if(!method(req,res,'POST'))return;
  const secret=getSecret(), provided=req.headers?.['x-webhook-secret'];
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32||typeof provided!=='string')return fail(res,401,'unauthorized');
  const a=Buffer.from(secret),b=Buffer.from(provided);
  if(a.length!==b.length||!timingSafeEqual(a,b))return fail(res,401,'unauthorized');
  return fail(res,503,'sync_not_configured');
 };
}
export default createHandler();
