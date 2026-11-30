// The table is deliberately public and contains fictional data only.
export async function loadDemoAccounts(base,key,fetcher=fetch){
 const url=new URL(base);
 if(url.protocol!=='https:' || !key.startsWith('sb_publishable_'))throw Error('demo unconfigured');
 const endpoint=new URL('/rest/v1/greenlite_demo_accounts',url.origin);
 endpoint.search=new URLSearchParams({select:'id,display_name,policy_number,loan_number,balance,zip,carrier_name',order:'id.asc'}).toString();
 const r=await fetcher(endpoint,{headers:{apikey:key,Authorization:'Bearer '+key}});
 if(!r.ok)throw Error('demo unavailable');
 const rows=await r.json();if(!Array.isArray(rows)||rows.length!==5)throw Error('demo unavailable');
 return rows.filter(x=>Number.isInteger(x.id)&&typeof x.display_name==='string'&&typeof x.policy_number==='string');
}

// A public carrier landing page is not an account-specific magic link.
const ALINSCO_PUBLIC_PORTAL = 'https://customers.alinscoinsurance.com/';
// Sample fixtures cannot authorize a real account or generate production requests.
export function sampleSession(account){
 return {customer:{first_name:account.display_name,zip:account.zip},active_policies:[{policy_number:account.policy_number,status:'Active',carriers:{carrier_name:account.carrier_name||'Example Insurance',customer_payment_url:account.carrier_name==='Allinsco'?ALINSCO_PUBLIC_PORTAL:null}}],active_loans:account.loan_number?[{loan_number:account.loan_number,balance:account.balance,status:'Active'}]:[]};
}
