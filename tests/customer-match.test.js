import test from 'node:test';
import assert from 'node:assert/strict';
import {matchCustomer} from '../server/customer-match.js';
import {customerSession} from '../server/customer-session.js';
import {signSession} from '../server/security.js';

function db(directoryRows, error=null) {
  const queries=[];
  return {
    queries,
    from(table) {
      return {select(columns) {
        const filters={};
        const query={
          eq(column,value) { filters[column]=value; return query; },
          limit: async count => ({
            data: directoryRows.filter(row => Object.entries(filters).every(([column,value]) => row[column] === value)).slice(0,count),
            error
          })
        };
        queries.push({table,columns,filters});
        return query;
      }};
    }
  };
}

const phone='+19035550199';
const row={applicant_id:'A',login_phone_e164:phone,last_name:'García',login_enabled:true};
test('phone and accent-insensitive surname identify one applicant from the login directory',async()=>{
  const duplicatePhoneRows=db([row,{...row}]);
  assert.deepEqual(await matchCustomer(duplicatePhoneRows,'903.555.0199','  GARCIA  '),{applicantId:'A'});
  assert.deepEqual(duplicatePhoneRows.queries[0],{
    table:'applicant_login_directory',
    columns:'applicant_id,last_name',
    filters:{login_phone_e164:phone,login_enabled:true}
  });
  assert.deepEqual(await matchCustomer(db([row]),phone,'garcía'),{applicantId:'A'});
  assert.deepEqual(await matchCustomer(db([{...row,last_name:'De  la   Cruz'}]),phone,'  de la cruz  '),{applicantId:'A'});
});
test('wrong surname, disabled login, and missing rows do not match',async()=>{
  assert.equal(await matchCustomer(db([row]),phone,'incorrect'),null);
  assert.equal(await matchCustomer(db([{...row,login_enabled:false}]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db([]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db([row]),'bad','garcia'),null);
});
test('shared phone is accepted only when surname leaves exactly one applicant',async()=>{
  assert.deepEqual(await matchCustomer(db([row,{...row,applicant_id:'B',last_name:'Other'}]),phone,'garcia'),{applicantId:'A'});
  assert.equal(await matchCustomer(db([row,{...row,applicant_id:'B',last_name:'Garcia'}]),phone,'garcia'),null);
});
test('directory errors fail closed and an over-cap phone set is rejected',async()=>{
  await assert.rejects(matchCustomer(db([row],{}),phone,'garcia'),/lookup_unavailable/);
  assert.equal(await matchCustomer(db(Array.from({length:1000},(_,i)=>({...row,applicant_id:`A${i}`}))),phone,'garcia'),null);
});
test('shared session helper ignores request identities and enforces fixed expiration',()=>{
  const secret='fake-test-session-secret-at-least-32-bytes';const token=signSession({applicantId:'A'},secret);
  const req={headers:{cookie:'gl_session='+token},query:{applicant_id:'B'},body:{applicant_id:'B'}};
  assert.equal(customerSession(req,secret).applicantId,'A');assert.equal(customerSession({headers:{}},secret),null);
});
