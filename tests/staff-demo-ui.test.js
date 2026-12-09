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

async function click(element) {
  assert.ok(element, 'expected an interactive element');
  await act(async () => {
    element.click();
    await wait();
  });
}

test('staff demo renders only fictional tickets and lets visitors try queue tools without API calls', async () => {
  const view = new Window({ url: 'https://portal.test/staff/demo' });
  view.document.body.innerHTML = '<div id="root"></div>';
  const fetchCalls = [];
  const restore = installGlobals(view, async (...args) => { fetchCalls.push(args); throw new Error('Demo must not make network requests'); });
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  let root;
  try {
    const { default: StaffRequestDemo } = await vite.ssrLoadModule('/src/StaffRequestDemo.jsx');
    root = createRoot(view.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(StaffRequestDemo, {
        t: (es) => es,
        lang: 'es',
        onSignIn: () => {},
      }));
      await wait();
    });

    assert.match(view.document.body.textContent, /VISTA DE DEMOSTRACIÓN/);
    assert.match(view.document.body.textContent, /Solo datos ficticios/);
    assert.match(view.document.body.textContent, /Jamie Sample/);
    assert.match(view.document.body.textContent, /Taylor Demo/);
    assert.equal(view.document.querySelectorAll('.staff-demo-card').length, 4);
    assert.ok(view.document.querySelector('#demo-staff-ticket-search'));
    assert.ok(view.document.querySelector('#demo-assignee-DEMO-1001'));
    assert.ok(view.document.querySelector('#demo-priority-DEMO-1001'));
    assert.ok(view.document.querySelector('#demo-note-DEMO-1001'));

    await setValue(view, view.document.querySelector('#demo-staff-status-filter'), 'in_progress');
    assert.equal(view.document.querySelectorAll('.staff-demo-card').length, 1);
    assert.match(view.document.body.textContent, /Riley Example/);
    assert.doesNotMatch(view.document.body.textContent, /Jamie Sample/);

    await setValue(view, view.document.querySelector('#demo-staff-status-filter'), 'all');
    await setValue(view, view.document.querySelector('#demo-staff-assignment-filter'), 'mine');
    assert.equal(view.document.querySelectorAll('.staff-demo-card').length, 2);
    await setValue(view, view.document.querySelector('#demo-staff-assignment-filter'), 'all');

    const status = view.document.querySelector('#demo-status-DEMO-1001');
    await setValue(view, status, 'in_progress');
    await setValue(view, view.document.querySelector('#demo-priority-DEMO-1001'), 'urgent');
    await setValue(view, view.document.querySelector('#demo-assignee-DEMO-1001'), 'demo-morgan');
    await click(view.document.querySelector('#demo-status-DEMO-1001').closest('article').querySelector('.staff-status-actions button'));
    assert.match(view.document.body.textContent, /Cambios aplicados solo a esta demostración/);
    assert.match(view.document.querySelector('#demo-status-DEMO-1001').closest('article').textContent, /Morgan Demo/);

    await setValue(view, view.document.querySelector('#demo-note-DEMO-1001'), 'Demo-only note for layout testing.');
    await click(view.document.querySelector('#demo-note-DEMO-1001').closest('.staff-notes').querySelector('button'));
    assert.match(view.document.body.textContent, /Demo-only note for layout testing/);
    assert.match(view.document.body.textContent, /Nota ficticia agregada/);

    await click(view.document.querySelector('.staff-demo-actions button'));
    assert.equal(view.document.querySelectorAll('.staff-demo-card').length, 4);
    assert.equal(view.document.querySelector('#demo-status-DEMO-1001').value, 'new');
    assert.doesNotMatch(view.document.body.textContent, /Demo-only note for layout testing/);
    assert.deepEqual(fetchCalls, [], 'the preview must never call an API or load the real queue');
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close();
    view.happyDOM.abort();
    restore();
  }
});
