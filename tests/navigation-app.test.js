import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createServer } from 'vite';

function waitForReact() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function click(element) {
  assert.ok(element, 'expected an interactive element to be present');
  await act(async () => {
    element.click();
    await waitForReact();
  });
}

async function waitForElement(document, selector) {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const element = document.querySelector(selector);
    if (element) return element;
    await act(async () => { await waitForReact(); });
  }
  assert.fail(`expected ${selector} to render`);
}

function captureGlobals(view, fetcher = async () => ({ ok: false, status: 404, json: async () => null })) {
  const names = [
    'window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event',
    'MouseEvent', 'MutationObserver', 'Document', 'Text', 'Comment',
    'HTMLIFrameElement', 'localStorage', 'location', 'history', 'ResizeObserver', 'fetch',
  ];
  const previous = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));

  for (const name of names) {
    let value;
    if (name === 'fetch') value = fetcher;
    else if (name === 'ResizeObserver') value = view.ResizeObserver;
    else value = view[name];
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

test('each home-menu option replaces the page instead of leaving home content above it', async () => {
  const view = new Window({ url: 'http://portal.test/insurance-card/?lang=en' });
  Object.defineProperty(view.navigator, 'userAgent', {
    configurable: true,
    value: 'Mozilla/5.0 (Linux; Android 15; Mobile)',
  });
  view.document.body.innerHTML = '<div id="root"></div>';
  view.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  let scrollY = 0;
  Object.defineProperty(view, 'scrollY', { configurable: true, get: () => scrollY });
  view.scrollTo = (_x, y) => { scrollY = y; };

  const restoreGlobals = captureGlobals(view);
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  const keyWarnings = [];
  const originalConsoleError = console.error;
  console.error = (...args) => {
    if (args.some((arg) => typeof arg === 'string' && arg.includes('same key'))) {
      keyWarnings.push(args.join(' '));
    }
    originalConsoleError(...args);
  };

  try {
    await act(async () => {
      await vite.ssrLoadModule('/src/main.jsx');
      await waitForReact();
    });

    const document = view.document;
    assert.equal(document.documentElement.classList.contains('android-device'), true);
    const assertOnlyRoute = (slug, heading) => {
      assert.equal(view.location.pathname.replace(/\/$/, '') || '/', '/' + slug);
      assert.equal(document.querySelectorAll('main.app').length, 1);
      assert.equal(document.querySelectorAll('.home-menu').length, 0);
      assert.equal(document.querySelectorAll('.page-heading h1').length, 1);
      assert.equal(document.querySelector('.page-heading h1')?.textContent, heading);
      assert.equal(document.querySelector('.section-label-title'), null);
      assert.equal(document.documentElement.lang, 'en');
    };

    // A deep link, including a trailing slash, must start directly on its page.
    assertOnlyRoute('insurance-card', 'View my insurance card');
    assert.ok(document.querySelector('.login-panel'), 'account destinations should show their own sign-in content');
    assert.equal(document.querySelector('.brand-logo')?.alt, 'Green Lite Insurance Agency');

    // Confirm the language control remains synchronized with the URL and page copy.
    await click(document.querySelector('.language-options button'));
    assert.equal(new URLSearchParams(view.location.search).get('lang'), 'es');
    assert.equal(document.documentElement.lang, 'es');
    assert.equal(document.querySelector('.brand-logo')?.alt, 'Agencia de seguros Green Lite');
    assert.equal(document.querySelector('.page-heading h1')?.textContent, 'Ver mi tarjeta de seguro');
    await click(document.querySelectorAll('.language-options button')[1]);
    assert.equal(new URLSearchParams(view.location.search).get('lang'), 'en');

    // Return home and enter guest browsing; all menu actions should replace this view.
    await click(document.querySelector('.back'));
    await click(document.querySelector('.guest-browse'));
    assert.equal(document.querySelectorAll('main.app').length, 1);
    assert.equal(document.querySelectorAll('.home-menu').length, 1);

    const staffButton = document.querySelector('.staff-home-button');
    assert.ok(staffButton, 'the home hero should provide a staff entry point');
    assert.equal(staffButton.textContent.trim(), 'Staff');
    await click(staffButton);
    assert.equal(view.location.pathname, '/staff/requests');
    await waitForElement(document, '.staff-demo-entry');
    assert.ok(document.querySelector('#staff-email'), 'the real staff queue stays behind its sign-in screen');
    await click(document.querySelector('.staff-demo-entry'));
    await waitForElement(document, '.staff-demo');
    assert.equal(view.location.pathname, '/staff/demo');
    assert.equal(document.querySelectorAll('.staff-demo-card').length, 4);
    assert.match(document.querySelector('.staff-demo-notice').textContent, /Fictional sample data only/);
    await click(document.querySelector('.staff-demo-actions button:last-child'));
    assert.equal(view.location.pathname, '/staff/requests');
    await waitForElement(document, '.staff-demo-entry');
    await click(document.querySelector('.back'));
    assert.equal(document.querySelectorAll('.home-menu').length, 1);

    const options = [
      ['pay-insurance', 'Pay insurance', null],
      ['insurance-card', 'View my insurance card', null],
      ['change-insurance', 'Request a policy change', null],
      ['pay-loan', 'Pay my loan', 0],
      ['renew-loan', 'Renew my loan', 0],
      ['apply-loan', 'Ask about a loan', 0],
      ['my-requests', 'My requests', 1],
      ['faq', 'Frequently asked questions', 1],
    ];

    for (const [slug, heading, groupIndex] of options) {
      if (!document.querySelector('.home-menu')) {
        await click(document.querySelector('.back'));
      }
      if (groupIndex !== null) {
        const group = document.querySelectorAll('.home-menu-group')[groupIndex];
        if (!group.open) await click(group.querySelector('summary'));
      }

      const link = document.querySelector(`a[data-route="${slug}"]`);
      assert.ok(link, `menu option ${slug} should be available`);
      assert.equal(new URL(link.href).pathname, '/' + slug);
      assert.equal(new URLSearchParams(new URL(link.href).search).get('lang'), 'en');

      scrollY = 360;
      document.documentElement.scrollTop = 360;
      await click(link);
      assertOnlyRoute(slug, heading);
      assert.equal(scrollY, 0, `${slug} should open at the top`);
      assert.equal(document.documentElement.scrollTop, 0);

      if (slug !== 'faq') {
        await click(document.querySelector('.back'));
        assert.equal(document.querySelectorAll('main.app').length, 1);
        assert.equal(document.querySelectorAll('.home-menu').length, 1);
      }
    }

    // Browser history must also replace, not stack, the route view.
    scrollY = 240;
    await act(async () => {
      view.history.back();
      await waitForReact();
    });
    assert.equal(view.location.pathname, '/');
    assert.equal(document.querySelectorAll('main.app').length, 1);
    assert.equal(document.querySelectorAll('.home-menu').length, 1);
    assert.equal(scrollY, 0);

    await act(async () => {
      view.history.forward();
      await waitForReact();
    });
    assertOnlyRoute('faq', 'Frequently asked questions');
    assert.equal(scrollY, 0);
    assert.deepEqual(keyWarnings, [], 'React sibling keys must remain unique during route changes');
  } finally {
    console.error = originalConsoleError;
    await vite.close();
    view.happyDOM.abort();
    restoreGlobals();
  }
});

test('staff demo deep link opens without a staff login or any staff API requests', async () => {
  const view = new Window({ url: 'http://portal.test/staff/demo/?lang=en' });
  view.document.body.innerHTML = '<div id="root"></div>';
  view.ResizeObserver = class { observe() {} disconnect() {} };
  const calls = [];
  const restoreGlobals = captureGlobals(view, async (url) => {
    calls.push(String(url));
    return { ok: false, status: 404, json: async () => null };
  });
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    await act(async () => {
      await vite.ssrLoadModule('/src/main.jsx');
      await waitForReact();
    });
    await waitForElement(view.document, '.staff-demo');
    assert.equal(view.location.pathname, '/staff/demo/');
    assert.equal(view.document.querySelectorAll('.staff-demo-card').length, 4);
    assert.equal(view.document.querySelector('#staff-email'), null);
    assert.equal(calls.some((url) => url.startsWith('/api/staff/')), false);
  } finally {
    await vite.close();
    view.happyDOM.abort();
    restoreGlobals();
  }
});
