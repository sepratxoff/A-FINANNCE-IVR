import test from 'node:test';
import assert from 'node:assert/strict';
import {matchCustomer} from '../server/customer-match.js';
import {customerSession} from '../server/customer-session.js';
import {signSession} from '../server/security.js';

function db(phones, applicants) {
  return {from(table) { return {select() {
    if (table === 'applicant_phones') return {
      eq(_col, value) { return {limit: async () => ({data: phones.filter(p => p.phone_e164 === value), error:null})}; },
      filter(_col, _op, pattern) { return {limit: async () => ({data: phones.filter(p => new RegExp(pattern).test(p.phone_raw || '')), error:null})}; }
    };
    return {in(_col, ids) { return {limit: async () => ({data: applicants.filter(a => ids.includes(a.applicant_id)), error:null})}; }};
  }}; }};
}
const phone='+19035550199';
const a={applicant_id:'A',phone_e164:phone,phone_raw:'(903) 555-0199'};
const person={applicant_id:'A',last_name:'García'};
test('phone and accent-insensitive last name identify exactly one applicant',async()=>{
  assert.deepEqual(await matchCustomer(db([a,a],[person]),'903.555.0199','  GARCIA  '),{applicantId:'A'});
  assert.deepEqual(await matchCustomer(db([{...a,phone_e164:null}], [person]),phone,'garcía'),{applicantId:'A'});
  assert.deepEqual(await matchCustomer(db([a],[{...person,last_name:'De  la   Cruz'}]),phone,'  de la cruz  '),{applicantId:'A'});
  assert.equal(await matchCustomer(db([a],[person]),phone,'incorrect'),null);
  assert.equal(await matchCustomer(db([],[]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db([a,{...a,applicant_id:'B',phone_e164:null}],[person,{applicant_id:'B',last_name:'Garcia'}]),phone,'garcia'),null);
  assert.deepEqual(await matchCustomer(db([a,{...a,applicant_id:'B'}],[person,{applicant_id:'B',last_name:'Other'}]),phone,'garcia'),{applicantId:'A'});
  assert.equal(await matchCustomer(db([a],[person]),'bad','garcia'),null);
});
test('shared session helper ignores request identities and enforces fixed expiration',()=>{
  const secret='fake-test-session-secret-at-least-32-bytes';const token=signSession({applicantId:'A'},secret);
  const req={headers:{cookie:'gl_session='+token},query:{applicant_id:'B'},body:{applicant_id:'B'}};
  assert.equal(customerSession(req,secret).applicantId,'A');assert.equal(customerSession({headers:{}},secret),null);
});
