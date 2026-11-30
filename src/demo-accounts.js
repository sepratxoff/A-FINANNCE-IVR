// The table is deliberately public and contains fictional data only.
export async function loadDemoAccounts(base,key,fetcher=fetch){
 const url=new URL(base);
 if(url.protocol!=='https:' || !key.startsWith('sb_publishable_'))throw Error('demo unconfigured');
 const endpoint=new URL('/rest/v1/greenlite_demo_accounts',url.origin);
 endpoint.search=new URLSearchParams({select:'id,display_name,policy_number,loan_number,balance,zip',order:'id.asc'}).toString();
 const r=await fetcher(endpoint,{headers:{apikey:key,Authorization:'Bearer '+key}});
 if(!r.ok)throw Error('demo unavailable');
 const rows=await r.json();if(!Array.isArray(rows)||rows.length!==5)throw Error('demo unavailable');
 return rows.filter(x=>Number.isInteger(x.id)&&typeof x.display_name==='string'&&typeof x.policy_number==='string');
}
