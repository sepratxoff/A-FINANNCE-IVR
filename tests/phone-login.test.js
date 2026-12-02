import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/auth/phone-login.js';
import {getCookie,verifySession} from '../server/security.js';
const secret='fake-session-secret-at-least-32-characters';
process.env.SESSION_COOKIE_SECRET=secret;
process.env.LOGIN_ATTEMPT_HASH_SECRET='fake-rate-limit-secret-at-least-32-characters';
const request=(input={phone:'9035550199',lastName:'Test'})=>({method:'POST',headers:{host:'example.test',origin:'https://example.test'},body:input});
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(data){this.data=data;return this}});
function fixture({match={applicantId:'A'},reservation=42,error=false}={}) {
 const calls=[]; const db={async rpc(name,args){calls.push({name,args});return {data:name==='reserve_login_attempt'?reservation:null,error:error?{}:null}}};
 return {calls,handler:createHandler({isEnabled:()=>true,getDb:()=>db,getIp:()=> '192.0.2.9',matcher:async()=>match,wait:async()=>{}})};
}
test('unique match issues the shared secure fixed session and records only hashes',async()=>{
 const {calls,handler}=fixture();const res=response();await handler(request(),res);
 assert.equal(res.statusCode,200);assert.deepEqual(res.data,{ok:true});assert.match(res.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax; Max-Age=1800/);
 const session=verifySession(getCookie(res.headers['Set-Cookie']),secret);assert.equal(session.applicantId,'A');
 assert.equal(calls[0].name,'reserve_login_attempt');assert.match(calls[0].args.p_phone_hash,/^[a-f0-9]{64}$/);assert.match(calls[0].args.p_ip_hash,/^[a-f0-9]{64}$/);assert.deepEqual(calls[1].args,{p_id:42,p_success:true});
});
test('no match and lock both return generic failure without cookie',async()=>{
 for(const config of [{match:null},{reservation:null}]){const {handler}=fixture(config),res=response();await handler(request(),res);assert.equal(res.statusCode,400);assert.deepEqual(res.data,{ok:false,error:'verification_failed'});assert.equal(res.headers['Set-Cookie'],undefined)}
});
test('disabled, database failure, invalid origin and untrusted IP fail closed',async()=>{
 let res=response();await createHandler({isEnabled:()=>false})(request(),res);assert.equal(res.statusCode,503);
 const {handler}=fixture({error:true});res=response();await handler(request(),res);assert.equal(res.statusCode,503);assert.equal(res.headers['Set-Cookie'],undefined);
 res=response();const bad=request();bad.headers.origin='https://other.test';await handler(bad,res);assert.equal(res.statusCode,403);
 res=response();await createHandler({isEnabled:()=>true,getIp:()=>null,wait:async()=>{}})(request(),res);assert.equal(res.statusCode,503);
});
test('invalid phone still reserves and records failure',async()=>{const f=fixture({match:null}),res=response();await f.handler(request({phone:'invalid',lastName:'Test'}),res);assert.equal(res.statusCode,400);assert.equal(f.calls.length,2);assert.equal(f.calls[1].args.p_success,false)});
