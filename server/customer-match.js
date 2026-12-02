import {normalizePhone} from './security.js';

const cleanName = value => typeof value === 'string'
  ? value.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US') : '';

// Match against the service-role-only, source-synced login directory.
export async function matchCustomer(db, phoneInput, lastName) {
  const phone = normalizePhone(phoneInput);
  const name = cleanName(lastName);
  if (!phone || !name || typeof lastName !== 'string' || lastName.length > 128) return null;

  const directory = await db.from('applicant_login_directory')
    .select('applicant_id,last_name')
    .eq('login_phone_e164', phone)
    .eq('login_enabled', true)
    .limit(1000);
  if (directory.error || !Array.isArray(directory.data)) throw Error('lookup_unavailable');
  // Avoid accepting a potentially incomplete set if an unusually shared phone hits the cap.
  if (directory.data.length >= 1000) return null;

  const matching = [...new Set(directory.data
    .filter(row => cleanName(row.last_name) === name)
    .map(row => row.applicant_id)
    .filter(id => typeof id === 'string' && id))];
  if (matching.length !== 1) return null;
  // Future second-factor extension point: verify possession before issuing a session.
  return {applicantId: matching[0]};
}
