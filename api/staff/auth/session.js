import { admin, setup, fail, method } from '../../../server/http.js';
import { resolveStaffMember, staffEnabled } from '../../../server/staff-auth.js';

export function createHandler({ getDb = admin, isEnabled = staffEnabled } = {}) {
  return async function handler(req, res) {
    setup(res);
    if (!method(req, res, 'GET')) return;
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');
    try {
      const staff = await resolveStaffMember(req, getDb());
      if (!staff) return res.status(200).json({ ok: true, authenticated: false });
      return res.status(200).json({
        ok: true,
        authenticated: true,
        staff: { id: staff.id, displayName: staff.display_name, role: staff.role },
      });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export default createHandler();
