import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

function installGlobals(view, fetcher) {
  const names = ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'MutationObserver', 'Document', 'Text', 'Comment', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'location', 'history', 'fetch'];
  const previous = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: name === 'fetch' ? fetcher : view[name] });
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
    const prototype = element instanceof view.HTMLSelectElement ? view.HTMLSelectElement.prototype : view.HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new view.Event('input', { bubbles: true }));
    element.dispatchEvent(new view.Event('change', { bubbles: true }));
    await wait();
  });
}

test('callback form captures page and preferred window, submits no browser identity, and confirms no appointment was booked', async () => {
  const view = new Window({ url: 'https://portal.test/renew-loan' });
  view.document.body.innerHTML = '<div id="root"></div>';
  let submitted;
  const fetcher = async (url, options) => {
    assert.equal(url, '/api/callback-requests');
    submitted = JSON.parse(options.body);
    return { ok: true, status: 201, json: async () => ({ ok: true, referenceCode: 'GL-12345678-1234-4234-8234-123456789ABC' }) };
  };
  const restore = installGlobals(view, fetcher);
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  let root;
  try {
    const { default: CallbackRequest } = await vite.ssrLoadModule('/src/CallbackRequest.jsx');
    root = createRoot(view.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(CallbackRequest, {
        t: (es) => es, lang: 'es', sourceRoute: 'renew-loan', loanNumber: 'LN-101', enabled: true,
      }));
      await wait();
    });
    await act(async () => {
      view.document.querySelector('.callback-open').click();
      await wait();
    });
    assert.match(view.document.body.textContent, /Usaremos el teléfono verificado/);
    await setValue(view, view.document.querySelector('#callback-window'), 'afternoon');
    await setValue(view, view.document.querySelector('#callback-message'), 'Please call about my renewal.');
    await act(async () => {
      view.document.querySelector('.callback-form').dispatchEvent(new view.Event('submit', { bubbles: true, cancelable: true }));
      await wait();
      await wait();
    });
    assert.deepEqual(submitted, {
      source_route: 'renew-loan',
      policy_number: null,
      loan_number: 'LN-101',
      preferred_callback_window: 'afternoon',
      customer_message: 'Please call about my renewal.',
      language: 'es',
    });
    assert.equal('applicant_id' in submitted, false);
    assert.equal('phone_e164' in submitted, false);
    assert.match(view.document.body.textContent, /Solicitud de llamada recibida/);
    assert.match(view.document.body.textContent, /Esta no es una cita confirmada/);
    assert.match(view.document.body.textContent, /GL-12345678-1234-4234-8234-123456789ABC/);
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close();
    view.happyDOM.abort();
    restore();
  }
});
