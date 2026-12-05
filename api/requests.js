import { admin, enabled, setup, body, fail, sameOrigin } from '../server/http.js';
import { customerSession } from '../server/customer-session.js';
import { notificationsEnabled, processNotificationQueue, staffNotificationsEnabled } from '../server/notifications.js';
import { validateServiceRequest } from '../server/requests.js';

const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const serviceEnabled = () => enabled() &&
  process.env.GREENLITE_ENABLE_SERVICE_REQUESTS === 'true' &&
  process.env.GREENLITE_ENABLE_STAFF_QUEUE === 'true';

export function createHandler({ getDb = admin, isEnabled = serviceEnabled, notificationsOn = notificationsEnabled,
  staffNotificationsOn = staffNotificationsEnabled, processNotifications = processNotificationQueue } = {}) {
  return async function handler(req, res) {
    setup(res);
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return fail(res, 405, 'method_not_allowed');
    }

    if (req.method === 'POST' && !sameOrigin(req)) return fail(res, 403, 'invalid_origin');
    const session = customerSession(req);
    if (!session || session.phoneVerified !== true || typeof session.verifiedPhone !== 'string') {
      return fail(res, 401, 'authentication_required');
    }

    try {
      const db = getDb();
      if (req.method === 'GET') {
        const { data, error } = await db.from('service_requests')
          .select('id,request_type,status,language,created_at,updated_at,sms_updates_opt_in')
          .eq('applicant_id', session.applicantId)
          .order('created_at', { ascending: false })
          .limit(50);
        if (error || !Array.isArray(data)) throw error || new Error('invalid request list');
        return res.status(200).json({
          ok: true,
          requests: data.filter((item) => requestIdPattern.test(item.id || '')).map((item) => ({
            referenceCode: 'GL-' + item.id.toUpperCase(),
            requestType: item.request_type,
            status: item.status,
            language: item.language,
            createdAt: item.created_at,
            updatedAt: item.updated_at,
            smsUpdatesOptIn: item.sms_updates_opt_in === true,
          })),
          notificationsEnabled: !!notificationsOn(),
        });
      }

      const request = validateServiceRequest(body(req));
      if (!request) return fail(res, 400, 'invalid_request');
      const smsUpdatesOptIn = request.smsUpdatesOptIn && !!notificationsOn();
      const { data, error } = await db.rpc('portal_create_service_request', {
        p_applicant: session.applicantId,
        p_type: request.type,
        p_language: request.language,
        p_policy: request.policy,
        p_payload: request.payload,
        p_verified_phone: session.verifiedPhone,
        p_sms_updates_opt_in: smsUpdatesOptIn,
        p_staff_notification: !!staffNotificationsOn(),
      });
      if (error) throw error;
      if (typeof data !== 'string' || !requestIdPattern.test(data)) return fail(res, 429, 'request_unavailable');
      if (notificationsOn()) {
        try { await processNotifications(db); } catch { /* The durable outbox keeps failed sends retryable. */ }
      }
      return res.status(201).json({
        ok: true,
        referenceCode: 'GL-' + data.toUpperCase(),
        status: 'new',
        smsUpdatesOptIn,
        notificationsEnabled: !!notificationsOn(),
      });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export default createHandler();
