import test from 'node:test';import assert from 'node:assert/strict';
import {createHandler} from '../api/webhooks/ezlynx-sync.js';
const res=()=>({setHeader(){},status(n){this.code=n;return this},json(x){this.data=x;return this}});
test('EZLynx receiver fails closed until sync is ready',async()=>{
 const secret='test-only-secret-at-least-32-bytes-long';const handler=createHandler({getSecret:()=>secret});
 for(const value of [undefined,'wrong',secret+'x']){let r=res();await handler({method:'POST',headers:{'x-webhook-secret':value}},r);assert.equal(r.code,401)}
 let r=res();await handler({method:'POST',headers:{'x-webhook-secret':secret}},r);assert.equal(r.code,503);assert.equal(r.data.error,'sync_not_configured');
 r=res();await createHandler({getSecret:()=>''})({method:'POST',headers:{'x-webhook-secret':''}},r);assert.equal(r.code,401);
});
import {parseEzlynxReport} from '../server/ezlynx-report.js';
const payload=csv=>({attachment:{extension:'csv',data:Buffer.from(csv).toString('base64')}});
test('parses and classifies both report types without interpreting customer data',()=>{
 let r=parseEzlynxReport(payload('Applicant_ID,Account_Name,Phone_1,Phone_2,Phone_3,Zip,Preferred_Language\nTEST,"Doe, Jane",9035551234,,,75670,es\nTotal,,,,,,\n'));
 assert.equal(r.type,'applicant_detail');assert.equal(r.rows.length,1);assert.equal(r.rows[0].Account_Name,'Doe, Jane');
 r=parseEzlynxReport(payload('Applicant_ID,Account_Name,Policy_Master_ID,Policy_Number,Master_Company,Policy_Type,Effective_Date,Expiration_Date,Premium,Status\nA,Fake Name,P1,N1,Example,Auto,2026-01-01,2027-01-01,100,Active\n'));
 assert.equal(r.type,'book_of_business');assert.equal(r.rows[0].Policy_Master_ID,'P1');
});
test('rejects malformed, duplicate and ambiguous reports',()=>{
 assert.throws(()=>parseEzlynxReport({attachment:{extension:'csv',data:'!!!'}}));
 assert.throws(()=>parseEzlynxReport(payload('Applicant_ID,Account_Name\n1,Test')));
 assert.throws(()=>parseEzlynxReport(payload('Applicant_ID,Account_Name,Phone_1,Phone_2,Phone_3,Zip,Preferred_Language\n1,Test,,,,,\n1,Test,,,,,')));
});
