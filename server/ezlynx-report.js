import {parse} from 'csv-parse/sync';
const policyHeaders=['Applicant_ID','Account_Name','Policy_Master_ID','Policy_Number','Master_Company','Policy_Type','Effective_Date','Expiration_Date','Premium','Status'];
const applicantHeaders=['Applicant_ID','Account_Name','Phone_1','Phone_2','Phone_3','Zip','Preferred_Language'];
const limit=2*1024*1024;
export function parseEzlynxReport(body){
 const attachment=body?.attachment;
 if(!attachment||attachment.extension!=='csv'||typeof attachment.data!=='string')throw new Error('invalid_attachment');
 const data=attachment.data;
 if(!data||data.length>Math.ceil(limit/3)*4+4||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data))throw new Error('invalid_base64');
 const bytes=Buffer.from(data,'base64');if(bytes.length>limit)throw new Error('report_too_large');
 const csv=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const rows=parse(csv,{bom:true,skip_empty_lines:true,relax_column_count:false});
 if(rows.length<2||rows.length>10001)throw new Error('invalid_report');
 const headers=rows.shift().map(s=>s.trim());
 if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw new Error('invalid_headers');
 const policy=policyHeaders.every(h=>headers.includes(h)), applicant=applicantHeaders.every(h=>headers.includes(h));
 if(policy===applicant)throw new Error('unknown_report');
 const output=[];const seen=new Set();
 for(const values of rows){
  const raw=Object.fromEntries(headers.map((h,i)=>[h,values[i].trim()]));
  if(/^total(?:s)?$/i.test(raw.Applicant_ID||'')||/^total(?:s)?$/i.test(raw.Account_Name||''))continue;
  const key=policy?raw.Policy_Master_ID:raw.Applicant_ID;
  if(!key||!raw.Applicant_ID||!raw.Account_Name||(policy&&!raw.Policy_Number)||seen.has(key))throw new Error('invalid_or_duplicate_row');
  seen.add(key);output.push(raw);
 }
 if(!output.length)throw new Error('empty_report');
 return {type:policy?'book_of_business':'applicant_detail',rows:output};
}
