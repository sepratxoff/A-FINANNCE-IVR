import {admin,enabled,setup,method,fail} from '../../server/http.js';
import {customerSession} from '../../server/customer-session.js';
export function createHandler({getDb=admin,isEnabled=enabled}={}) {return async function handler(req,res){
 setup(res);if(!method(req,res,'GET'))return;if(!isEnabled())return fail(res,503,'service_unavailable');
 const session=customerSession(req);if(!session)return res.status(200).json({authenticated:false});
 try{const db=getDb();const [customer,policies,loans]=await Promise.all([
 db.from('applicants').select('applicant_id,first_name,last_name,zip').eq('applicant_id',session.applicantId).maybeSingle(),
 db.from('policies').select('policy_number,status,effective_date,expiration_date,id_card_pdf_url,resolved_carrier_slug,carriers(carrier_name,customer_payment_url,customer_portal_url,payment_phone,claims_phone,quick_pay_fields)').eq('applicant_id',session.applicantId).eq('status','Active'),
 db.from('loans').select('loan_number,loan_type,balance,min_payment,next_due_date,renewal_eligible,payment_checkout_url,status').eq('applicant_id',session.applicantId).eq('status','Active')]);
 if(customer.error||policies.error||loans.error)throw new Error('database');if(!customer.data)return res.status(200).json({authenticated:false});
 const result={authenticated:true,expires_at:session.exp,customer:customer.data,active_policies:policies.data||[],active_loans:loans.data||[]};
 if(session.phoneVerified===true)result.phone_verified=true;
 return res.status(200).json(result);
 }catch{return fail(res,503,'service_unavailable')}
};}
export default createHandler();
