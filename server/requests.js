const MAX_NOTE=1000;
const TYPES=new Set(['change_insurance','renew_loan','id_card_request']);
export function validateServiceRequest(input){
 if(!input || typeof input!=='object' || Array.isArray(input) || !TYPES.has(input.request_type) || !['es','en'].includes(input.language))return null;
 const type=input.request_type,policy=input.policy_number;
 if(type!=='renew_loan'&&(typeof policy!=='string'||!policy.trim()||policy.length>100))return null;
 const note=input.note??'';
 if(typeof note!=='string'||note.length>MAX_NOTE)return null;
 const changeTypes=['car','driver','address','coverage_other'];
 if(type==='change_insurance'&&!changeTypes.includes(input.change_type))return null;
 const renewalTypes=['same','more'];
 if(type==='renew_loan'&&!renewalTypes.includes(input.renewal_type))return null;
 // Strict allowlist: ignore caller-supplied identity, account, and storage paths.
 const payload=type==='change_insurance'?{change_type:input.change_type,note:note.trim()}:type==='renew_loan'?{renewal_type:input.renewal_type,note:note.trim()}:{};
 return {type,language:input.language,policy:type==='renew_loan'?null:policy.trim(),payload};
}
