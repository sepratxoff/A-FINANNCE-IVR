const ROUTES = new Set([
  'home', 'pay-insurance', 'renew-loan', 'pay-loan', 'apply-loan', 'faq',
  'change-insurance', 'insurance-card',
]);
const WINDOWS = new Set(['morning', 'afternoon', 'anytime']);

export function validateCallbackRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !ROUTES.has(input.source_route) ||
      !WINDOWS.has(input.preferred_callback_window) || !['es', 'en'].includes(input.language)) return null;

  const policyNumber = input.policy_number ?? null;
  const loanNumber = input.loan_number ?? null;
  const customerMessage = input.customer_message ?? '';
  if (policyNumber !== null && (typeof policyNumber !== 'string' || !policyNumber.trim() || policyNumber.trim().length > 100)) return null;
  if (loanNumber !== null && (typeof loanNumber !== 'string' || !loanNumber.trim() || loanNumber.trim().length > 100)) return null;
  if (customerMessage !== null && (typeof customerMessage !== 'string' || customerMessage.length > 1000)) return null;
  if (['pay-loan', 'renew-loan'].includes(input.source_route) && policyNumber !== null) return null;
  if (!['pay-loan', 'renew-loan'].includes(input.source_route) && loanNumber !== null) return null;

  return {
    sourceRoute: input.source_route,
    policyNumber: typeof policyNumber === 'string' ? policyNumber.trim() : null,
    loanNumber: typeof loanNumber === 'string' ? loanNumber.trim() : null,
    preferredCallbackWindow: input.preferred_callback_window,
    language: input.language,
    customerMessage: typeof customerMessage === 'string' ? customerMessage.trim() : '',
  };
}
