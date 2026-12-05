import { setup, fail, method, sameOrigin } from '../../../server/http.js';
import { clearStaffCookie } from '../../../server/staff-auth.js';

export default function handler(req, res) {
  setup(res);
  if (!method(req, res, 'POST')) return;
  if (!sameOrigin(req)) return fail(res, 403, 'invalid_origin');
  res.setHeader('Set-Cookie', clearStaffCookie());
  return res.status(200).json({ ok: true });
}
