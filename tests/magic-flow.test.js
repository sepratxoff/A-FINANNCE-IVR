import test from 'node:test';import assert from 'node:assert/strict';
import {createHandler as createLink} from '../api/ivr/create-magic-link.js';
import {createHandler as redeemLink} from '../api/go/[token].js';
import {createHandler as sessionMe} from '../api/session/me.js';
const secret='fictional-integration-test-secret-over-32-bytes';
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(v){this.data=v;return this},redirect(n,v){this.statusCode=n;this.location=v;return this}});
function fakeDb(){
 let link;const records={applicants:{applicant_id:'fictional',first_name:'Ana',last_name:'Ejemplo',zip:'75670'},policies:[{policy_number:'TEST-001',carriers:{carrier_name:'Example'}}],loans:[]};
 return {from(table){
  if(table==='magic_sessions')return {
   select:()=>({eq:(_col,hash)=>({gt:()=>({maybeSingle:async()=>({data:link&&link.token_hash===hash&&Date.parse(link.expires_at)>Date.now()?link:null,error:null})})})}),
   insert:async row=>{link={...row,used_at:null};return {error:null}},
   update:({used_at})=>({eq:(_col,hash)=>({is:()=>({gt:()=>({select:()=>({maybeSingle:async()=>{
    if(!link||link.token_hash!==hash||link.used_at||Date.parse(link.expires_at)<=Date.now())return {data:null,error:null};
    link.used_at=used_at;return {data:link,error:null};
   }})})})})})
  };
  return {select(){return {eq(column,value){if(column==='applicant_id')assert.equal(value,'fictional');return this},maybeSingle:async()=>({data:records[table],error:null}),then(resolve,reject){return Promise.resolve({data:records[table],error:null}).then(resolve,reject)}}}};
 }};
}
test('IVR link to feature signs in and reads only the fictional account; can reopen before expiry',async()=>{
 process.env.IVR_API_SECRET=secret;process.env.SESSION_COOKIE_SECRET=secret;process.env.NEXT_PUBLIC_APP_URL='https://example.com';const db=fakeDb(),options={isEnabled:()=>true,getDb:()=>db};
 let r=response();await createLink(options)({method:'POST',headers:{authorization:'Bearer '+secret},body:{applicant_id:'fictional',feature:'pay-insurance',language:'en'}},r);assert.equal(r.statusCode,201);
 const token=new URL(r.data.url).pathname.split('/').pop();r=response();await redeemLink(options)({method:'GET',headers:{},query:{token}},r);assert.equal(r.location,'/pay-insurance?lang=en');const cookie=r.headers['Set-Cookie'].split(';')[0];assert.match(r.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax/);
 r=response();await sessionMe(options)({method:'GET',headers:{cookie}},r);assert.equal(r.data.customer.first_name,'Ana');assert.equal(r.data.active_policies[0].policy_number,'TEST-001');assert.deepEqual(r.data.active_loans,[]);
 r=response();await redeemLink(options)({method:'GET',headers:{},query:{token}},r);assert.equal(r.location,'/pay-insurance?lang=en');assert.ok(r.headers['Set-Cookie']);
});
