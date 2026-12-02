import {normalizePhone} from './security.js';

const cleanName = value => typeof value === 'string'
  ? value.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US') : '';

// Login remains disabled until rate-limit and trusted-IP behavior is validated.
export async function matchCustomer(db, phoneInput, lastName) {
  const phone = normalizePhone(phoneInput);
  const name = cleanName(lastName);
  if (!phone || !name || typeof lastName !== 'string' || lastName.length > 128) return null;
  // Match punctuation variants in raw data too, including rows with a different or
  // empty E.164 field. Re-normalize every returned value rather than trusting regex.
  const digits = phone.slice(2);
  const pattern = '^[^0-9]*(1[^0-9]*)?' + [...digits].join('[^0-9]*') + '[^0-9]*$';
  const [e164, raw] = await Promise.all([
    db.from('applicant_phones').select('applicant_id,phone_e164,phone_raw').eq('phone_e164', phone).limit(1000),
    db.from('applicant_phones').select('applicant_id,phone_e164,phone_raw').filter('phone_raw', 'match', pattern).limit(1000)
  ]);
  if (e164.error || raw.error || !Array.isArray(e164.data) || !Array.isArray(raw.data)) throw Error('lookup_unavailable');
  if (e164.data.length >= 1000 || raw.data.length >= 1000) return null;
  const ids = [...new Set([...e164.data, ...raw.data].filter(row =>
    normalizePhone(row.phone_e164) === phone || normalizePhone(row.phone_raw) === phone
  ).map(row => row.applicant_id).filter(id => typeof id === 'string' && id))];
  if (!ids.length) return null;
  const customers = await db.from('applicants').select('applicant_id,last_name').in('applicant_id', ids).limit(1000);
  if (customers.error || !Array.isArray(customers.data)) throw Error('lookup_unavailable');
  if (customers.data.length >= 1000) return null;
  const matching = [...new Set(customers.data.filter(row => cleanName(row.last_name) === name).map(row => row.applicant_id).filter(id => ids.includes(id)))];
  if (matching.length !== 1) return null;
  // Future second-factor extension point: verify possession before issuing a session.
  return {applicantId: matching[0]};
}
