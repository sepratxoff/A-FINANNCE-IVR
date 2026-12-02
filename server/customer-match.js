import {normalizePhone} from './security.js';

const cleanName = value => typeof value === 'string'
  ? value.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US') : '';

// Match against the service-role-only, source-synced login directory.
export async function matchCustomer(db, phoneInput, lastName) {
  const phone = normalizePhone(phoneInput);
  const name = cleanName(lastName);
  if (!phone || !name || typeof lastName !== 'string' || lastName.length > 128) return null;

  const directory = await db.from('applicant_login_directory')
    .select('applicant_id,first_name,last_name')
    .eq('login_phone_e164', phone)
    .eq('login_enabled', true)
    .limit(1000);
  if (directory.error || !Array.isArray(directory.data)) throw Error('lookup_unavailable');
  // Avoid accepting a potentially incomplete set if an unusually shared phone hits the cap.
  if (directory.data.length >= 1000) return null;

  const candidates = directory.data.filter(row => cleanName(row.last_name) === name
    && typeof row.applicant_id === 'string' && row.applicant_id);
  const applicantIds = [...new Set(candidates.map(row => row.applicant_id))];
  if (!applicantIds.length) return null;
  if (applicantIds.length === 1) return {applicantId: applicantIds[0]};

  // Repeated source records for the same phone and full name may represent a
  // closed/expired account plus its current record. Never merge different people.
  const fullNames = new Set(candidates.map(row => `${cleanName(row.first_name)}\u0000${cleanName(row.last_name)}`));
  if (fullNames.size !== 1 || candidates.some(row => !cleanName(row.first_name))) return null;

  const activePolicies = await db.from('policies')
    .select('applicant_id')
    .in('applicant_id', applicantIds)
    .eq('status', 'Active')
    .limit(1000);
  if (activePolicies.error || !Array.isArray(activePolicies.data)) throw Error('lookup_unavailable');
  if (activePolicies.data.length >= 1000) return null;

  const activeApplicantIds = [...new Set(activePolicies.data
    .map(row => row.applicant_id)
    .filter(id => applicantIds.includes(id)))];
  // Resolve duplicate IDs only when the matching full name has exactly one
  // applicant with an active policy. No active or multiple active IDs stay closed.
  if (activeApplicantIds.length !== 1) return null;
  return {applicantId: activeApplicantIds[0]};
}
