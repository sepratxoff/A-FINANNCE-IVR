import { admin, setup, fail, method } from '../../server/http.js';
import { authorized } from '../../server/security.js';
import { notificationsEnabled, processNotificationQueue } from '../../server/notifications.js';

export function createHandler({ getDb = admin, isEnabled = notificationsEnabled, getSecret = () => process.env.CRON_SECRET } = {}) {
  return async function handler(req, res) {
    setup(res);
    if (!method(req, res, 'GET')) return;
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');
    const secret = getSecret();
    if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) return fail(res, 503, 'service_unavailable');
    if (!authorized(req.headers?.authorization, secret)) return fail(res, 401, 'unauthorized');
    try {
      const result = await processNotificationQueue(getDb());
      return res.status(200).json({ ok: true, ...result });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export default createHandler();
