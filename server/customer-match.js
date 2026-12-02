import {normalizePhone} from './security.js';
// Return nothing for unknown, mismatched, or shared phones. Do not log inputs.
export async function matchCustomer(db,phoneInput,lastName){
 const phone=normalizePhone(phoneInput);
 if(!phone||typeof lastName!=='string'||!lastName.trim()||lastName.length>128)return null;
 const result=await db.from('applicant_phones').select('applicant_id,phone_e164').eq('phone_e164',phone).limit(1000);
 if(result.error||!Array.isArray(result.data))throw Error('lookup_unavailable');
 if(result.data.length>=1000)return null;
 const ids=[...new Set(result.data.map(row=>row.applicant_id).filter(x=>typeof x==='string'&&x))];
 if(ids.length!==1)return null;
 const stored=result.data.find(row=>row.applicant_id===ids[0]&&row.phone_e164===phone)?.phone_e164;
 if(!stored)return null;
 const customer=await db.from('applicants').select('applicant_id,last_name').eq('applicant_id',ids[0]).maybeSingle();
 if(customer.error)throw Error('lookup_unavailable');
 const clean=x=>typeof x==='string'?x.normalize('NFC').trim().toLocaleLowerCase('en-US'):'';
 if(!clean(customer.data?.last_name)||clean(customer.data.last_name)!==clean(lastName))return null;
 return {applicantId:ids[0],storedPhone:stored};
}
