import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlatformSafeAreaClass,
  buildNavigationUrl,
  buildRouteHref,
  languageFromSearch,
  normalizeRoutePath,
  pushRoute,
  readRouteLocation,
  resetScrollPosition,
  subscribeToPopState,
} from '../src/navigation.js';

function createFakeWindow(initialHref) {
  let currentUrl = new URL(initialHref);
  let index = 0;
  const entries = [{ url: new URL(currentUrl), state: null }];
  const listeners = new Map();
  const document = {
    documentElement: { scrollTop: 240 },
    body: { scrollTop: 240 },
    scrollingElement: { scrollTop: 240 },
  };

  const view = {
    document,
    scrollCalls: [],
    scrollTo(x, y) {
      this.scrollCalls.push([x, y]);
    },
    addEventListener(type, listener) {
      const group = listeners.get(type) || new Set();
      group.add(listener);
      listeners.set(type, group);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event) {
      for (const listener of listeners.get(event.type) || []) listener(event);
    },
  };

  Object.defineProperty(view, 'location', { get: () => currentUrl });
  view.history = {
    scrollRestoration: 'auto',
    get state() {
      return entries[index].state;
    },
    pushState(state, _title, destination) {
      currentUrl = new URL(destination, currentUrl);
      entries.splice(index + 1);
      entries.push({ url: new URL(currentUrl), state });
      index = entries.length - 1;
    },
    replaceState(state, _title, destination) {
      currentUrl = new URL(destination, currentUrl);
      entries[index] = { url: new URL(currentUrl), state };
    },
    back() {
      if (index === 0) return;
      currentUrl = new URL(entries[--index].url);
      view.dispatchEvent({ type: 'popstate' });
    },
    forward() {
      if (index >= entries.length - 1) return;
      currentUrl = new URL(entries[++index].url);
      view.dispatchEvent({ type: 'popstate' });
    },
  };
  return view;
}

test('direct route URLs normalize trailing slashes and honor the selected language', () => {
  assert.equal(normalizeRoutePath('/'), '/');
  assert.equal(normalizeRoutePath('change-insurance'), '/change-insurance');
  assert.equal(normalizeRoutePath('//change-insurance///'), '/change-insurance');
  assert.deepEqual(
    readRouteLocation(new URL('https://portal.example/change-insurance/?lang=en&src=qr'), 'es'),
    { path: '/change-insurance', language: 'en' },
  );
  assert.equal(languageFromSearch('?lang=fr', 'en'), 'en');
  assert.equal(languageFromSearch('', 'fr'), 'es');
});

test('menu links preserve query context and put the active language in direct URLs', () => {
  assert.equal(
    buildRouteHref('/pay-loan', '?src=qr&lang=es', 'en'),
    '/pay-loan?src=qr&lang=en',
  );

  const url = buildNavigationUrl(
    '/faq?lang=en',
    'https://portal.example/?src=qr&lang=es#home',
    'en',
  );
  assert.equal(url.href, 'https://portal.example/faq?src=qr&lang=en');

  const preserved = buildNavigationUrl(
    '/insurance-card',
    'https://portal.example/?src=qr&lang=en#home',
    'en',
  );
  assert.equal(preserved.href, 'https://portal.example/insurance-card?src=qr&lang=en');
});

test('push, browser back, and forward keep the correct route, language, and top scroll position', () => {
  const view = createFakeWindow('https://portal.example/?lang=es&src=qr#home');
  const paths = [];
  const languages = [];
  const unsubscribe = subscribeToPopState(view, {
    onPathChange: (path) => paths.push(path),
    onLanguageChange: (language) => languages.push(language),
    fallbackLanguage: () => 'es',
  });

  assert.equal(view.history.scrollRestoration, 'manual');
  assert.equal(pushRoute(view, '/pay-insurance?lang=en&src=qr', 'en'), '/pay-insurance');
  assert.equal(view.location.href, 'https://portal.example/pay-insurance?lang=en&src=qr');
  assert.equal(pushRoute(view, '/faq?lang=en&src=qr', 'en'), '/faq');
  assert.equal(view.location.pathname, '/faq');
  assert.deepEqual(view.scrollCalls, [[0, 0], [0, 0]]);

  view.history.back();
  assert.deepEqual([paths.at(-1), languages.at(-1)], ['/pay-insurance', 'en']);
  view.history.back();
  assert.deepEqual([paths.at(-1), languages.at(-1)], ['/', 'es']);
  view.history.forward();
  assert.deepEqual([paths.at(-1), languages.at(-1)], ['/pay-insurance', 'en']);
  view.history.forward();
  assert.deepEqual([paths.at(-1), languages.at(-1)], ['/faq', 'en']);
  assert.equal(view.document.documentElement.scrollTop, 0);
  assert.equal(view.document.body.scrollTop, 0);
  assert.equal(view.document.scrollingElement.scrollTop, 0);
  assert.deepEqual(view.scrollCalls, Array(6).fill([0, 0]));

  unsubscribe();
  assert.equal(view.history.scrollRestoration, 'auto');
});

test('scroll reset handles browser scroll roots and DOMs without scrollTo', () => {
  const view = {
    document: {
      documentElement: { scrollTop: 80 },
      body: { scrollTop: 80 },
    },
  };
  resetScrollPosition(view);
  assert.equal(view.document.documentElement.scrollTop, 0);
  assert.equal(view.document.body.scrollTop, 0);
});

test('Android devices receive an extra bottom-nav safe-area class', () => {
  const states = [];
  const view = {
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 15; Mobile)' },
    document: {
      documentElement: {
        classList: {
          toggle(name, enabled) {
            states.push([name, enabled]);
          },
        },
      },
    },
  };

  assert.equal(applyPlatformSafeAreaClass(view), true);
  assert.deepEqual(states.at(-1), ['android-device', true]);

  view.navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
  assert.equal(applyPlatformSafeAreaClass(view), false);
  assert.deepEqual(states.at(-1), ['android-device', false]);
});
