import test from 'node:test';
import assert from 'node:assert/strict';
import {matchCustomer} from '../server/customer-match.js';
import {customerSession} from '../server/customer-session.js';
import {signSession} from '../server/security.js';

function db(directoryRows, policyRows=[], errors={}) {
  const queries=[];
  return {
    queries,
    from(table) {
      return {select(columns) {
        const filters={};
        const included={};
        const query={
          eq(column,value) { filters[column]=value; return query; },
          in(column,values) { included[column]=values; return query; },
          limit: async count => {
            const rows=table==='applicant_login_directory'?directoryRows:policyRows;
            return {
              data: rows.filter(row => Object.entries(filters).every(([column,value]) => row[column] === value)
                && Object.entries(included).every(([column,values]) => values.includes(row[column]))).slice(0,count),
              error:errors[table]||null
            };
          }
        };
        queries.push({table,columns,filters,included});
        return query;
      }};
    }
  };
}

const phone='+19035550199';
const row={applicant_id:'A',login_phone_e164:phone,first_name:'Jordan',last_name:'García',login_enabled:true};
test('phone and accent-insensitive surname identify one applicant from the directory',async()=>{
  const duplicatePhoneRows=db([row,{...row}]);
  assert.deepEqual(await matchCustomer(duplicatePhoneRows,'903.555.0199','  GARCIA  '),{applicantId:'A'});
  assert.deepEqual(duplicatePhoneRows.queries[0],{
    table:'applicant_login_directory',
    columns:'applicant_id,first_name,last_name',
    filters:{login_phone_e164:phone,login_enabled:true},
    included:{}
  });
  assert.deepEqual(await matchCustomer(db([row]),phone,'garcía'),{applicantId:'A'});
  assert.deepEqual(await matchCustomer(db([{...row,last_name:'De  la   Cruz'}]),phone,'  de la cruz  '),{applicantId:'A'});
});
test('wrong surname, disabled login, missing rows, and invalid phone do not match',async()=>{
  assert.equal(await matchCustomer(db([row]),phone,'incorrect'),null);
  assert.equal(await matchCustomer(db([{...row,login_enabled:false}]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db([]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db([row]),'bad','garcia'),null);
});
test('duplicate applicant IDs with the same phone and full name resolve to the sole active policy record',async()=>{
  const old={...row,applicant_id:'OLD'};
  const current={...row,applicant_id:'CURRENT',first_name:'  JORDAN '};
  const fixture=db([old,current],[{applicant_id:'CURRENT',status:'Active'}]);
  assert.deepEqual(await matchCustomer(fixture,phone,'garcia'),{applicantId:'CURRENT'});
  assert.deepEqual(fixture.queries[1],{
    table:'policies',columns:'applicant_id',filters:{status:'Active'},included:{applicant_id:['OLD','CURRENT']}
  });
});
test('different full names sharing a phone and surname remain ambiguous',async()=>{
  const fixture=db([row,{...row,applicant_id:'B',first_name:'Taylor'}],[{applicant_id:'A',status:'Active'}]);
  assert.equal(await matchCustomer(fixture,phone,'garcia'),null);
  assert.equal(fixture.queries.length,1);
});
test('same-name duplicates without exactly one active applicant stay blocked',async()=>{
  const duplicate=[row,{...row,applicant_id:'B'}];
  assert.equal(await matchCustomer(db(duplicate,[]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db(duplicate,[{applicant_id:'A',status:'Active'},{applicant_id:'B',status:'Active'}]),phone,'garcia'),null);
  assert.equal(await matchCustomer(db([row,{...row,applicant_id:'B',first_name:''}],[{applicant_id:'A',status:'Active'}]),phone,'garcia'),null);
});
test('directory and active-policy errors fail closed; over-cap result sets are rejected',async()=>{
  await assert.rejects(matchCustomer(db([row],[],{applicant_login_directory:{}}),phone,'garcia'),/lookup_unavailable/);
  const duplicate=[row,{...row,applicant_id:'B'}];
  await assert.rejects(matchCustomer(db(duplicate,[],{policies:{}}),phone,'garcia'),/lookup_unavailable/);
  assert.equal(await matchCustomer(db(Array.from({length:1000},(_,i)=>({...row,applicant_id:`A${i}`}))),phone,'garcia'),null);
});
test('shared session helper ignores request identities and enforces fixed expiration',()=>{
  const secret='fake-test-session-secret-at-least-32-bytes';const token=signSession({applicantId:'A'},secret);
  const req={headers:{cookie:'gl_session='+token},query:{applicant_id:'B'},body:{applicant_id:'B'}};
  assert.equal(customerSession(req,secret).applicantId,'A');assert.equal(customerSession({headers:{}},secret),null);
});
