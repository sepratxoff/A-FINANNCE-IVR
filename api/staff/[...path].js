import { setup, fail } from '../../server/http.js';
import {
  createLoginHandler,
  createLogoutHandler,
  createSessionHandler,
} from '../../server/staff-auth-routes.js';
import { createHandler as createRequestsHandler } from '../../server/staff-requests-route.js';

const routes = new Map([
  ['auth/login', createLoginHandler()],
  ['auth/logout', createLogoutHandler()],
  ['auth/session', createSessionHandler()],
  ['requests', createRequestsHandler()],
]);

export default function handler(req, res) {
  const pathParam = req.query?.path;
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  const route = (Array.isArray(pathParam) ? pathParam.join('/') :
    typeof pathParam === 'string' && pathParam ? pathParam :
      pathname.replace(/^\/api\/staff\/?/, '')).replace(/\/+$/, '');
  const endpoint = routes.get(route);
  if (!endpoint) {
    setup(res);
    return fail(res, 404, 'not_found');
  }
  return endpoint(req, res);
}
