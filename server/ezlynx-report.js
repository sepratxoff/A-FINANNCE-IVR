import {parse} from 'csv-parse/sync';
import {normalizePhone} from './security.js';
const policyHeaders=['Applicant_ID','Account_Name','Policy_Master_ID','Policy_Number','Status','Policy_Type','Line_Of_Business','Master_Company','Agency_Code','Term','Effective_Date','Expiration_Date','Cancellation_Date','Premium','Annualized_Premium'];
const applicantHeaders=['Account Name','Applicant ID','Applicant Type','Relation','Phone - Home','Phone - Cell','Email - Primary','Address - Line 1','Address - Line 2','Address - City','Address - State','Address - Zip','Branch','Assigned Producer','CSR','Created Date','Total Applicants','Applicant Labels','Preferred Language'];
const limit=2*1024*1024;
const applicantFields={'Applicant Type':'applicant_type','Email - Primary':'email','Address - Line 1':'address_line1','Address - Line 2':'address_line2','Address - City':'city','Address - State':'state','Address - Zip':'zip','Branch':'branch','Assigned Producer':'assigned_producer','CSR':'csr','Applicant Labels':'applicant_labels'};
const policyFields={Account_Name:'account_name',Status:'status',Policy_Type:'policy_type',Line_Of_Business:'line_of_business',Master_Company:'raw_master_company',Writing_Company_Name:'raw_writing_company',Billing_Company:'raw_billing_company',Agency_Code:'agency_code',Term:'term',Source:'source',Transaction_Type:'transaction_type'};
function date(v){if(!v)return undefined;let y,m,d;if(/^\d{4}-\d{2}-\d{2}$/.test(v))[y,m,d]=v.split('-').map(Number);else if(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v))[m,d,y]=v.split('/').map(Number);else throw Error('invalid_date');const day=new Date(Date.UTC(y,m-1,d));if(day.getUTCFullYear()!==y||day.getUTCMonth()!==m-1||day.getUTCDate()!==d)throw Error('invalid_date');return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
function money(v){if(!v)return undefined;const text=v.replace(/[$,]/g,'');if(!/^\d+(\.\d{1,2})?$/.test(text)||!Number.isFinite(Number(text)))throw Error('invalid_premium');return text}
function fields(raw,map){const result={};for(const [source,target] of Object.entries(map))if(raw[source])result[target]=raw[source];return result}
function optionalDate(target,raw,source){if(raw[source])target[{'Created Date':'ezlynx_created_date',Effective_Date:'effective_date',Expiration_Date:'expiration_date',Cancellation_Date:'cancellation_date'}[source]]=date(raw[source])}
export function parseEzlynxReport(body){
 const a=body?.attachment;if(!a||String(a.extension).toLowerCase()!=='csv'||typeof a.data!=='string')throw Error('invalid_attachment');
 const data=a.data;if(!data||data.length>Math.ceil(limit/3)*4+4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data))throw Error('invalid_base64');
 const bytes=Buffer.from(data,'base64');if(bytes.length>limit)throw Error('report_too_large');
 const rows=parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{bom:true,skip_empty_lines:true,relax_column_count:false});if(rows.length<2||rows.length>10001)throw Error('invalid_report');
 const headers=rows.shift().map(s=>s.trim());if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error('invalid_headers');
 const policy=policyHeaders.every(h=>headers.includes(h)), applicant=applicantHeaders.every(h=>headers.includes(h));if(policy===applicant)throw Error('unknown_report');
 const records=[];const keys=new Set();
 for(const values of rows){
  const raw=Object.fromEntries(headers.map((h,i)=>[h,values[i].trim()]));const id=raw[policy?'Applicant_ID':'Applicant ID'];const name=raw[policy?'Account_Name':'Account Name'];
  if(/^total(?:s)?$/i.test(id||'')||/^total(?:s)?$/i.test(name||''))continue;
  if(!id||!name)throw Error('invalid_row');
  if(policy){const master=raw.Policy_Master_ID;if(!master||!raw.Policy_Number||!raw.Status||keys.has(master))throw Error('invalid_or_duplicate_row');keys.add(master);
   const p={policy_master_id:master,applicant_id:id,policy_number:raw.Policy_Number,...fields(raw,policyFields)};
   for(const key of ['Effective_Date','Expiration_Date','Cancellation_Date'])optionalDate(p,raw,key);
   if(raw.Premium)p.premium=money(raw.Premium);if(raw.Annualized_Premium)p.annualized_premium=money(raw.Annualized_Premium);records.push({policy:p});
  }else{
   const customer={applicant_id:id,account_name:name,...fields(raw,applicantFields)};optionalDate(customer,raw,'Created Date');
   if(raw['Preferred Language']){const lang=raw['Preferred Language'].toLowerCase();if(['spanish','es','español'].includes(lang))customer.preferred_language='es';else if(['english','en','inglés'].includes(lang))customer.preferred_language='en';else throw Error('invalid_language');customer.ezlynx_preferred_language=raw['Preferred Language']}
   const relation=raw.Relation||'Applicant';const phones=[];for(const [column,type] of [['Phone - Cell','cell'],['Phone - Home','home']])if(raw[column])phones.push({applicant_id:id,phone_raw:raw[column],phone_e164:normalizePhone(raw[column]),phone_type:type,relation});
   records.push({applicant:customer,phones});
  }
 }
 if(!records.length)throw Error('empty_report');return {type:policy?'bob_expanded':'applicant_detail',records};
}
