import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

function installGlobals(view, fetcher) {
  const names = [
    'window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event',
    'MouseEvent', 'MutationObserver', 'Document', 'Text', 'Comment', 'HTMLInputElement',
    'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'location', 'history', 'fetch',
  ];
  const previous = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const name of names) {
    const value = name === 'fetch' ? fetcher : view[name];
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  return () => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  };
}

async function setValue(view, element, value) {
  await act(async () => {
    const prototype = element instanceof view.HTMLSelectElement
      ? view.HTMLSelectElement.prototype
      : element instanceof view.HTMLTextAreaElement
        ? view.HTMLTextAreaElement.prototype
        : view.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new view.Event('input', { bubbles: true }));
    element.dispatchEvent(new view.Event('change', { bubbles: true }));
    await wait();
  });
}

test('staff dashboard requires an individual login and then shows callback context and private queue controls', async () => {
  const view = new Window({ url: 'https://portal.test/staff/requests' });
  view.document.body.innerHTML = '<div id="root"></div>';
  const calls = [];
  let loginBody;
  let demoClicks = 0;
  const ticketId = '22222222-2222-4222-8222-222222222222';
  const staffId = '12345678-1234-4abc-8def-1234567890ab';
  const fetcher = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (url === '/api/staff/auth/session') {
      return { ok: true, status: 200, json: async () => ({ ok: true, authenticated: false }) };
    }
    if (url === '/api/staff/auth/login') {
      loginBody = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({
        ok: true, staff: { id: staffId, displayName: 'Morgan Staff', role: 'staff' },
      }) };
    }
    if (String(url).startsWith('/api/staff/requests?')) {
      return { ok: true, status: 200, json: async () => ({
        ok: true,
        currentStaff: { id: staffId, displayName: 'Morgan Staff', role: 'staff' },
        staffMembers: [{ id: staffId, displayName: 'Morgan Staff', role: 'staff' }],
        tickets: [{
          id: ticketId, ticket_type: 'callback', request_type: 'callback', customer_name: 'Casey Customer',
          phone_e164: '+19035550199', source_route: 'renew-loan', loan_number: 'LN-20',
          preferred_callback_window: 'morning', customer_message: 'Please call about the renewal.',
          context_snapshot: { loan_type: 'auto', renewal_eligible: true }, status: 'new', priority: 'normal',
          assigned_staff_id: '', created_at: '2026-11-30T15:00:00Z', updated_at: '2026-11-30T15:00:00Z', payload: {},
        }],
        notes: [{ id: '1', ticket_id: ticketId, staff_member_id: staffId, staffName: 'Morgan Staff', body: 'Review before calling.', created_at: '2026-11-30T15:15:00Z' }],
        events: [{ id: '1', ticket_id: ticketId, staff_member_id: staffId, staffName: 'Morgan Staff', event_type: 'ticket_updated', created_at: '2026-11-30T15:15:00Z' }],
      }) };
    }
    throw new Error('Unexpected request ' + url);
  };
  const restore = installGlobals(view, fetcher);
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  let root;
  try {
    const { default: StaffRequestQueue } = await vite.ssrLoadModule('/src/StaffRequestQueue.jsx');
    root = createRoot(view.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(StaffRequestQueue, { t: (es) => es, lang: 'es', onDemo: () => { demoClicks += 1; } }));
      await wait();
      await wait();
    });
    assert.ok(view.document.querySelector('#staff-email'));
    assert.ok(view.document.querySelector('#staff-password'));
    assert.equal(view.document.querySelector('#staff-token'), null);
    assert.match(view.document.body.textContent, /Solo las cuentas invitadas/);
    assert.match(view.document.body.textContent, /Ver demostración con datos ficticios/);
    await act(async () => {
      view.document.querySelector('.staff-demo-entry').click();
      await wait();
    });
    assert.equal(demoClicks, 1, 'the login page should offer a separate demo option');

    await setValue(view, view.document.querySelector('#staff-email'), 'morgan@example.test');
    await setValue(view, view.document.querySelector('#staff-password'), 'secure-password');
    await act(async () => {
      view.document.querySelector('.staff-login-form').dispatchEvent(new view.Event('submit', { bubbles: true, cancelable: true }));
      await wait();
      await wait();
    });

    assert.deepEqual(loginBody, { email: 'morgan@example.test', password: 'secure-password' });
    assert.match(view.document.body.textContent, /Atención del equipo/);
    assert.match(view.document.body.textContent, /Morgan Staff/);
    assert.match(view.document.body.textContent, /Solicitud de llamada/);
    assert.match(view.document.body.textContent, /Renovación de préstamo/);
    assert.match(view.document.body.textContent, /LN-20/);
    assert.match(view.document.body.textContent, /Por la mañana/);
    assert.match(view.document.body.textContent, /Please call about the renewal/);
    assert.match(view.document.body.textContent, /Review before calling/);
    assert.ok(view.document.querySelector('#assignee-' + ticketId));
    assert.ok(view.document.querySelector('#priority-' + ticketId));
    assert.ok(view.document.querySelector('#note-' + ticketId));
    assert.ok(calls.some((call) => call.url.startsWith('/api/staff/requests?')));
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close();
    view.happyDOM.abort();
    restore();
  }
});

test('disabled staff access still provides a safe demo entry point without enabling the real queue', async () => {
  const view = new Window({ url: 'https://portal.test/staff/requests' });
  view.document.body.innerHTML = '<div id="root"></div>';
  let demoClicks = 0;
  const fetcher = async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) });
  const restore = installGlobals(view, fetcher);
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  let root;
  try {
    const { default: StaffRequestQueue } = await vite.ssrLoadModule('/src/StaffRequestQueue.jsx');
    root = createRoot(view.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(StaffRequestQueue, {
        t: (es) => es, lang: 'es', onDemo: () => { demoClicks += 1; },
      }));
      await wait();
      await wait();
    });
    assert.match(view.document.body.textContent, /El acceso del equipo no está habilitado/);
    assert.ok(view.document.querySelector('.staff-demo-entry'));
    await act(async () => {
      view.document.querySelector('.staff-demo-entry').click();
      await wait();
    });
    assert.equal(demoClicks, 1);
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close();
    view.happyDOM.abort();
    restore();
  }
});
