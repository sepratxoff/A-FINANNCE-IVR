// Server-only transport. This is not wired to login until challenge binding,
// atomic rate limits and single-use verification have been reviewed in staging.
export function telnyxConfig(env=process.env){
 const key=env.TELNYX_API_KEY,profile=env.TELNYX_VERIFY_PROFILE_ID;
 if(typeof key!=='string'||!key.trim()||typeof profile!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profile))throw Error('telnyx_unavailable');
 return {key,profile};
}
async function request(config,path,payload,fetcher){
 const response=await fetcher('https://api.telnyx.com/v2/'+path,{method:'POST',headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('telnyx_unavailable');
 try{return await response.json()}catch{throw Error('telnyx_unavailable')}
}
export async function startVerification(config,storedPhone,fetcher=fetch){
 if(!/^\+1\d{10}$/.test(storedPhone))throw Error('invalid_phone');
 const result=await request(config,'verifications/sms',{phone_number:storedPhone,verify_profile_id:config.profile},fetcher);
 if(result?.data?.status!=='pending'||typeof result?.data?.id!=='string'||!result.data.id)throw Error('telnyx_unavailable');
 return result.data.id;
}
export async function checkVerification(config,storedPhone,code,fetcher=fetch){
 if(!/^\+1\d{10}$/.test(storedPhone)||typeof code!=='string'||!/^\d{4,10}$/.test(code))return false;
 const result=await request(config,'verifications/by_phone_number/'+encodeURIComponent(storedPhone)+'/actions/verify',{code,verify_profile_id:config.profile},fetcher);
 return result?.data?.response_code==='accepted';
}
