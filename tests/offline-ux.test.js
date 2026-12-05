import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { act } from 'react';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

function installGlobals(view) {
  const names = [
    'window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event',
    'MouseEvent', 'MutationObserver', 'Document', 'Text', 'Comment', 'HTMLIFrameElement',
    'ResizeObserver', 'localStorage', 'location', 'history', 'fetch',
  ];
  const previous = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const name of names) {
    const value = name === 'fetch' ? async () => { throw new TypeError('offline'); }
      : name === 'ResizeObserver' ? class { observe() {} disconnect() {} }
        : view[name];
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

test('offline cached app keeps main navigation and contact/help visible without claiming private data is available', async () => {
  const view = new Window({ url: 'http://portal.test/' });
  view.document.body.innerHTML = '<div id="root"></div>';
  Object.defineProperty(view.navigator, 'onLine', { configurable: true, value: false });
  const restore = installGlobals(view);
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    await act(async () => {
      await vite.ssrLoadModule('/src/main.jsx');
      await wait();
      await wait();
    });
    const document = view.document;
    assert.ok(document.querySelector('.offline-status'));
    assert.match(document.querySelector('.offline-status').textContent, /Conexión limitada/);
    assert.match(document.querySelector('.offline-status').textContent, /No se enviarán solicitudes/);
    assert.ok(document.querySelector('.home-menu'));
    for (const route of ['pay-insurance', 'insurance-card', 'change-insurance', 'pay-loan', 'renew-loan', 'my-requests', 'faq']) {
      assert.ok(document.querySelector(`a[data-route="${route}"]`), `${route} stays visible in offline browsing`);
    }
    assert.equal(document.querySelector('.login-panel'), null, 'offline mode keeps public browsing available');
    assert.ok(document.querySelector('.helpbar'), 'the primary help bar stays visible');
  } finally {
    await vite.close();
    view.happyDOM.abort();
    restore();
  }
});

test('service worker caches only public shell/assets and bypasses customer/API endpoints', () => {
  const worker = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(worker, /\/api\//);
  assert.match(worker, /\/rest\//);
  assert.match(worker, /request\.method !== 'GET'/);
  assert.match(worker, /MAX_ASSETS = 80/);
  assert.doesNotMatch(worker, /localStorage|sessionStorage|service_requests/);
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.lang, 'es-US');
  assert.equal(manifest.start_url, '/?lang=es&source=pwa');
});
