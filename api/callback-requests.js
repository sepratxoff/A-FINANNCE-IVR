import { admin, enabled, setup, body, fail, sameOrigin } from '../server/http.js';
import { customerSession } from '../server/customer-session.js';
import { validateCallbackRequest } from '../server/support-tickets.js';

const ticketIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const callbackEnabled = () => enabled() &&
  process.env.GREENLITE_ENABLE_SERVICE_REQUESTS === 'true' &&
  process.env.GREENLITE_ENABLE_STAFF_QUEUE === 'true';

export function createHandler({ getDb = admin, isEnabled = callbackEnabled } = {}) {
  return async function handler(req, res) {
    setup(res);
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return fail(res, 405, 'method_not_allowed');
    }
    if (!sameOrigin(req)) return fail(res, 403, 'invalid_origin');
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');

    const session = customerSession(req);
    if (!session || session.phoneVerified !== true || typeof session.verifiedPhone !== 'string') {
      return fail(res, 401, 'authentication_required');
    }

    const input = body(req);
    if (Buffer.byteLength(JSON.stringify(input), 'utf8') > 8192) return fail(res, 413, 'request_too_large');
    const request = validateCallbackRequest(input);
    if (!request) return fail(res, 400, 'invalid_request');

    try {
      const { data, error } = await getDb().rpc('portal_create_callback_ticket', {
        p_applicant: session.applicantId,
        p_verified_phone: session.verifiedPhone,
        p_source_route: request.sourceRoute,
        p_policy_number: request.policyNumber,
        p_loan_number: request.loanNumber,
        p_preferred_callback_window: request.preferredCallbackWindow,
        p_language: request.language,
        p_customer_message: request.customerMessage || null,
      });
      if (error) throw error;
      if (typeof data !== 'string' || !ticketIdPattern.test(data)) return fail(res, 429, 'request_unavailable');
      return res.status(201).json({
        ok: true,
        referenceCode: 'GL-' + data.toUpperCase(),
        status: 'new',
        preferredCallbackWindow: request.preferredCallbackWindow,
      });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export default createHandler();
