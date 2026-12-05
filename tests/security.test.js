import test from 'node:test';
import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import { normalizePhone, signSession, verifySession, getCookie, authorized, hashToken, newToken, cookie } from '../server/security.js';
import {createHandler as createMagic} from '../api/ivr/create-magic-link.js';
import {createHandler as redeemMagic} from '../api/go/[token].js';
import {createHandler as lookup} from '../api/ivr/lookup-caller.js';

const secret='test-only-secret-longer-than-32-characters';
function response(){return {headers:{},statusCode:0,setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(x){this.data=x;return this},redirect(n,url){this.statusCode=n;this.location=url;return this}}}
test('phone numbers accept US formats only',()=>{assert.equal(normalizePhone('(903) 555-1234'),'+19035551234');assert.equal(normalizePhone('+1 903-555-1234'),'+19035551234');assert.equal(normalizePhone('+44 1234567890'),null);assert.equal(normalizePhone('9035551234 ext 2'),null)});
test('sessions reject tampering, malformed data, duplicate cookies and expiry',()=>{const signed=signSession({applicantId:'example'},secret,0);assert.equal(verifySession(signed,secret,1).applicantId,'example');assert.equal(verifySession(signed,secret,1800000),null);assert.equal(verifySession(signed+'x',secret,1),null);assert.equal(verifySession(signed,'wrong',1),null);assert.equal(getCookie('gl_session=a; gl_session=b'),null);assert.equal(getCookie('x=1; gl_session=abc'),'abc');assert.match(cookie(signed),/HttpOnly; Secure; SameSite=Lax; Max-Age=1800/);assert.throws(()=>signSession({applicantId:'x'},'short'))});
test('bearer authentication fails closed',()=>{assert.equal(authorized('Bearer '+secret,secret),true);assert.equal(authorized('Bearer '+secret,undefined),false);assert.equal(authorized('Bearer wrong',secret),false)});
test('lookup rejects unauthenticated and invalid inputs before DB access',async()=>{process.env.IVR_API_SECRET=secret;let called=0;const handler=lookup({isEnabled:()=>true,getDb:()=>{called++;throw Error()}});let res=response();await handler({method:'POST',headers:{},body:{phone:'9035551234'}},res);assert.equal(res.statusCode,401);res=response();await handler({method:'POST',headers:{authorization:'Bearer '+secret},body:{phone:'bad'}},res);assert.equal(res.statusCode,400);assert.equal(called,0)});
test('magic link creation uses a hash, validates destination and rejects unauthorized',async()=>{process.env.IVR_API_SECRET=secret;process.env.NEXT_PUBLIC_APP_URL='https://example.com';let saved;const handler=createMagic({isEnabled:()=>true,getDb:()=>({from:()=>({insert:async x=>{saved=x;return {error:null}}})})});let res=response();await handler({method:'POST',headers:{authorization:'Bearer '+secret},body:{applicant_id:'123',feature:'pay-insurance'}},res);assert.equal(res.statusCode,201);const token=new URL(res.data.url).pathname.split('/').pop();assert.equal(saved.token_hash,hashToken(token));assert.notEqual(saved.token_hash,token);assert.equal(saved.language,'es');res=response();await handler({method:'POST',headers:{authorization:'Bearer '+secret},body:{applicant_id:'123',feature:'//evil'}},res);assert.equal(res.statusCode,400)});
test('magic links can reopen before expiry, set secure cookie and safely handle invalid tokens',async()=>{process.env.SESSION_COOKIE_SECRET=secret;let used=false;const db={from:()=>({select:()=>({eq:()=>({gt:()=>({maybeSingle:async()=>({data:used?{applicant_id:'123',target_feature:'pay-insurance',language:'es'}:null,error:null})})})}),update:()=>({eq:()=>({is:()=>({gt:()=>({select:()=>({maybeSingle:async()=>({data:used?null:(used=true,{applicant_id:'123',target_feature:'pay-insurance',language:'es'}),error:null})})})})})})})};const handler=redeemMagic({isEnabled:()=>true,getDb:()=>db});const token=newToken();let res=response();await handler({method:'GET',headers:{},query:{token}},res);assert.equal(res.location,'/pay-insurance?lang=es');assert.match(res.headers['Set-Cookie'],/HttpOnly; Secure/);res=response();await handler({method:'GET',headers:{},query:{token}},res);assert.equal(res.location,'/pay-insurance?lang=es');res=response();await handler({method:'GET',headers:{},query:{token:'invalid'}},res);assert.equal(res.location,'/expired-link')});
test('disabled integration fails closed',async()=>{const handler=lookup({isEnabled:()=>false,getDb:()=>{throw Error('must not access DB')}});const res=response();await handler({method:'POST',headers:{},body:{}},res);assert.equal(res.statusCode,503)});

test('session endpoint scopes every query to the signed applicant',async()=>{
 const {createHandler:sessionMe}=await import('../api/session/me.js');process.env.SESSION_COOKIE_SECRET=secret;
 const filters=[];const records={applicants:{applicant_id:'customer-a',first_name:'Test',last_name:'User',zip:'75670'},policies:[],loans:[]};
 const db={from(table){return {select(){const query={eq(column,value){filters.push([table,column,value]);return this},maybeSingle(){return Promise.resolve({data:records[table],error:null})},then(resolve,reject){return Promise.resolve({data:records[table],error:null}).then(resolve,reject)}};return query}}}};
 const handler=sessionMe({isEnabled:()=>true,getDb:()=>db}),res=response();const token=signSession({applicantId:'customer-a',phoneVerified:true,verifiedPhone:'+19035551234'},secret);
 await handler({method:'GET',headers:{cookie:'gl_session='+token}},res);
 assert.equal(res.statusCode,200);assert.equal(res.data.authenticated,true);for(const table of ['applicants','policies','loans'])assert.ok(filters.some(([t,c,v])=>t===table&&c==='applicant_id'&&v==='customer-a'));
 const noSession=response();await handler({method:'GET',headers:{}},noSession);assert.deepEqual(noSession.data,{authenticated:false});
});

test('magic link ignores explicit prefetches without touching customer data',async()=>{
 let calls=0;const handler=redeemMagic({isEnabled:()=>true,getDb:()=>{calls++;throw Error('must not consume')}});
 const res=response();res.end=function(){this.ended=true;return this};await handler({method:'GET',headers:{'sec-purpose':'prefetch;prerender'},query:{token:newToken()}},res);
 assert.equal(res.statusCode,204);assert.equal(res.ended,true);assert.equal(calls,0);assert.equal(res.headers['Set-Cookie'],undefined);
});
test('magic link creation validates language, channel, TTL, base URL and token expiry',async()=>{
 process.env.IVR_API_SECRET=secret;process.env.NEXT_PUBLIC_APP_URL='https://example.com';let saved;let calls=0;
 const handler=createMagic({isEnabled:()=>true,getDb:()=>({from:()=>({insert:async row=>{calls++;saved=row;return {error:null}}})})});
 for(const bad of [{language:'xx'},{channel:'email'},{ttl_minutes:0},{ttl_minutes:20},{ttl_minutes:61},{feature:'../bad'}]){let res=response();await handler({method:'POST',headers:{authorization:'Bearer '+secret},body:{applicant_id:'sample',...bad}},res);assert.equal(res.statusCode,400)}
 assert.equal(calls,0);const before=Date.now();let res=response();await handler({method:'POST',headers:{authorization:'Bearer '+secret},body:{applicant_id:'sample',feature:'insurance-card',language:'en'}},res);assert.equal(res.statusCode,201);assert.equal(saved.target_feature,'insurance-card');assert.equal(saved.language,'en');assert.ok(Date.parse(saved.expires_at)>=before+30*60*1000);assert.ok(Date.parse(saved.expires_at)<=Date.now()+30*60*1000);
 process.env.NEXT_PUBLIC_APP_URL='http://example.com';res=response();await handler({method:'POST',headers:{authorization:'Bearer '+secret},body:{applicant_id:'sample'}},res);assert.equal(res.statusCode,503);assert.equal(calls,1);
});

test('GHL lookup forwards optional ZIP and returns RPC status unchanged',async()=>{
 process.env.IVR_API_SECRET=secret;const calls=[];const result={match_status:'ambiguous_shared_phone',match_count:2};
 const handler=lookup({isEnabled:()=>true,getDb:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:result,error:null}}})});
 const req=body=>({method:'POST',headers:{authorization:'Bearer '+secret},body});let res=response();
 await handler(req({phone:'(903) 555-1234'}),res);assert.deepEqual(res.data,result);assert.deepEqual(calls[0],{name:'lookup_caller_by_phone',args:{p_phone:'+19035551234',p_zip:null}});
 res=response();await handler(req({phone:'9035551234',zip:' 01234 '}),res);assert.equal(calls[1].args.p_zip,'01234');
 for(const zip of ['1234','12a45','12345-6789',12345,{},'123456']){res=response();await handler(req({phone:'9035551234',zip}),res);assert.equal(res.statusCode,400);assert.equal(res.data.error,'invalid_zip')}
 assert.equal(calls.length,2);
});

test('HEAD and known link preview bots never consume or sign in',async()=>{
 let calls=0;const handler=redeemMagic({isEnabled:()=>true,getDb:()=>{calls++;throw Error('must not access DB')}});
 for(const [method,ua] of [['HEAD',''],['GET','WhatsApp/2.0'],['GET','facebookexternalhit/1.1'],['GET','Applebot'],['GET','Slackbot'],['GET','Google-PageRenderer']]){const res=response();res.end=function(){return this};await handler({method,headers:{'user-agent':ua},query:{token:newToken()}},res);assert.equal(res.statusCode,204);assert.equal(res.headers['Set-Cookie'],undefined)}assert.equal(calls,0);
});

test('session expires exactly 30 minutes after sign-in and old cookies are invalidated',()=>{
 const token=signSession({applicantId:'example'},secret,0);assert.ok(verifySession(token,secret,1799999));assert.equal(verifySession(token,secret,1800000),null);
 const payload=Buffer.from(JSON.stringify({applicantId:'example',exp:86400})).toString('base64url');const old=payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');assert.equal(verifySession(old,secret,1),null);
});

test('existing phone-login and IVR magic-link sessions remain accepted for account data without OTP changes', async()=>{
 const {createHandler:sessionMe}=await import('../api/session/me.js');
 process.env.SESSION_COOKIE_SECRET=secret;
 const handler=sessionMe({isEnabled:()=>true,getDb:()=>({from(table){let applicantId='';const result={eq(column,value){if(column==='applicant_id')applicantId=value;return this},maybeSingle(){return Promise.resolve({data:{applicant_id:applicantId,first_name:'Existing'},error:null})},then(resolve,reject){return Promise.resolve({data:table==='applicants'?{applicant_id:applicantId,first_name:'Existing'}:[],error:null}).then(resolve,reject)}};return{select(){return result}}}})});
 for(const applicantId of ['existing-phone-login','existing-ivr-login']){
  const token=signSession({applicantId},secret),res=response();
  await handler({method:'GET',headers:{cookie:'gl_session='+token}},res);
  assert.equal(res.statusCode,200);assert.equal(res.data.authenticated,true);assert.equal(res.data.customer.applicant_id,applicantId);assert.equal(res.data.phone_verified,undefined);
 }
});
