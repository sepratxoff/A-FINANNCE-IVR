import { createClient } from '@supabase/supabase-js';
export function admin() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Database configuration missing');
  const parsed=new URL(url); if(parsed.protocol!=='https:')throw new Error('Invalid database URL');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
export function enabled(){return process.env.GREENLITE_ENABLE_CUSTOMER_API==='true';}
export function setup(res){res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');}
export function body(req){if (!req.body || typeof req.body!=='object' || Array.isArray(req.body)) return {};return req.body;}
export function fail(res,status,code){return res.status(status).json({ok:false,error:code});}
export function method(req,res,expected){if(req.method!==expected){res.setHeader('Allow',expected);fail(res,405,'method_not_allowed');return false}return true;}
export function sameOrigin(req) {
  try { const origin=new URL(req.headers.origin);return origin.protocol==='https:' && origin.host===req.headers.host; } catch { return false; }
}
