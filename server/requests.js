const MAX_NOTE = 1000;
const TYPES = new Set(['change_insurance', 'renew_loan', 'id_card_request']);
const CHANGE_TYPES = new Set(['car', 'driver', 'address', 'coverage_other']);
const RENEWAL_TYPES = new Set(['same', 'more']);

export function validateServiceRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !TYPES.has(input.request_type) || !['es', 'en'].includes(input.language)) return null;

  const type = input.request_type;
  const policy = input.policy_number;
  if (type !== 'renew_loan' && (typeof policy !== 'string' || !policy.trim() || policy.length > 100)) return null;
  const note = input.note ?? '';
  const loanNumber = input.loan_number ?? null;
  if (typeof note !== 'string' || note.length > MAX_NOTE) return null;
  if (loanNumber !== null && (typeof loanNumber !== 'string' || !loanNumber.trim() || loanNumber.trim().length > 100)) return null;
  if (type !== 'renew_loan' && loanNumber !== null) return null;
  if (input.sms_updates_opt_in !== undefined && typeof input.sms_updates_opt_in !== 'boolean') return null;
  if (type === 'change_insurance' && !CHANGE_TYPES.has(input.change_type)) return null;
  if (type === 'renew_loan' && !RENEWAL_TYPES.has(input.renewal_type)) return null;

  // Strict allowlist: ignore caller-supplied identity, account, and storage paths.
  const payload = type === 'change_insurance'
    ? { change_type: input.change_type, note: note.trim() }
    : type === 'renew_loan'
      ? { renewal_type: input.renewal_type, note: note.trim(), ...(loanNumber ? { loan_number: loanNumber.trim() } : {}) }
      : {};

  return {
    type,
    language: input.language,
    policy: type === 'renew_loan' ? null : policy.trim(),
    payload,
    smsUpdatesOptIn: input.sms_updates_opt_in === true,
  };
}
