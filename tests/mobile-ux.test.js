import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { routeForPath } from '../src/navigation.js';

test('home menu puts three common tasks first and groups loans and help', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: HomeMenu, handleMenuNavigation, items } = await vite.ssrLoadModule('/src/HomeMenu.jsx');
    const spanish = renderToStaticMarkup(React.createElement(HomeMenu, { t: (es) => es, onNavigate: () => {} }));
    const english = renderToStaticMarkup(React.createElement(HomeMenu, { t: (_es, en) => en, onNavigate: () => {} }));

    assert.match(spanish, /LO MÁS SOLICITADO/);
    assert.match(spanish, /Pagar mi seguro/);
    assert.match(spanish, /Ver mi tarjeta de seguro/);
    assert.match(spanish, /Solicitar un cambio/);
    assert.ok(spanish.indexOf('Pagar mi seguro') < spanish.indexOf('Ver mi tarjeta de seguro'));
    assert.ok(spanish.indexOf('Ver mi tarjeta de seguro') < spanish.indexOf('Solicitar un cambio'));
    assert.match(spanish, /<details class="home-menu-group">/);
    assert.equal((spanish.match(/<details class="home-menu-group">/g) || []).length, 2);
    assert.match(spanish, /Préstamos/);
    assert.match(spanish, /Ayuda/);
    assert.match(spanish, /Mis solicitudes/);
    assert.match(english, /My requests/);
    assert.doesNotMatch(spanish, /<details class="home-menu-group" open=/);
    assert.match(english, /POPULAR ACTIONS/);
    assert.match(english, /Pay insurance/);
    assert.match(english, /View my insurance card/);
    assert.match(english, /Request a policy change/);
    assert.match(english, /Loans/);
    assert.match(english, /Help/);

    const expectedRoutes = [
      'pay-insurance', 'insurance-card', 'change-insurance',
      'pay-loan', 'renew-loan', 'apply-loan', 'my-requests', 'faq',
    ];
    for (const route of expectedRoutes) {
      assert.equal(routeForPath('/' + route + '/', items)?.[0], route);
    }
    assert.equal(routeForPath('/not-a-menu-route', items), null);

    const links = [...spanish.matchAll(/<a class="menu-card" data-route="([^"]+)" href="([^"]+)"/g)];
    assert.deepEqual(links.map(([, route]) => route), expectedRoutes);
    assert.deepEqual(links.map(([, , href]) => href), expectedRoutes.map((route) => '/' + route));

    const navigated = [];
    for (const [, , href] of links) {
      const event = { button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      assert.equal(handleMenuNavigation(event, href, (target) => navigated.push(target)), true);
      assert.equal(event.defaultPrevented, true);
    }
    assert.deepEqual(navigated, expectedRoutes.map((route) => '/' + route));

    const localized = renderToStaticMarkup(React.createElement(HomeMenu, {
      t: (_es, en) => en,
      search: '?src=qr&lang=es',
      lang: 'en',
      onNavigate: () => {},
    }));
    const localizedLinks = [...localized.matchAll(/<a class="menu-card" data-route="([^"]+)" href="([^"]+)"/g)];
    assert.deepEqual(localizedLinks.map(([, , href]) => href.replaceAll('&amp;', '&')), expectedRoutes.map((route) => '/' + route + '?src=qr&lang=en'));

    const modifiedClick = { button: 0, ctrlKey: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    assert.equal(handleMenuNavigation(modifiedClick, '/faq', () => assert.fail('modified clicks should use the browser default')), false);
    assert.equal(modifiedClick.defaultPrevented, false);
  } finally {
    await vite.close();
  }
});

test('loan information route collects no personal information or photos', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: LoanInformation } = await vite.ssrLoadModule('/src/LoanInformation.jsx');
    const html = renderToStaticMarkup(React.createElement(LoanInformation, {
      t: (es) => es,
      wa: 'https://wa.me/19039385626?text=loan-help',
    }));

    assert.match(html, /La solicitud de préstamo en línea no está disponible/);
    assert.match(html, /tel:\+19039385626/);
    assert.match(html, /https:\/\/wa\.me\/19039385626/);
    assert.match(html, /target="_blank" rel="noopener noreferrer"/);
    assert.doesNotMatch(html, /<form|<input|<textarea|type="file"/);
  } finally {
    await vite.close();
  }
});

test('compact help bar keeps direct contact actions visible without an unsupported live status', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: HelpBar } = await vite.ssrLoadModule('/src/HelpBar.jsx');
    const html = renderToStaticMarkup(React.createElement(HelpBar, {
      t: (es) => es,
      wa: 'https://wa.me/19039385626?text=help',
    }));

    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /¿Necesita ayuda\?/);
    assert.match(html, /WhatsApp/);
    assert.match(html, /href="tel:\+19039385626"/);
    assert.match(html, /rel="noopener noreferrer"/);
    assert.doesNotMatch(html, /A SU SERVICIO|HERE FOR YOU|class="online"/);
  } finally {
    await vite.close();
  }
});

test('sign-in keeps a phone keypad field, policy-matched labels, and both help paths', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: PhoneGate } = await vite.ssrLoadModule('/src/PhoneGate.jsx');
    const spanish = renderToStaticMarkup(React.createElement(PhoneGate, {
      t: (es) => es,
      onSignedIn: () => {},
    }));
    const english = renderToStaticMarkup(React.createElement(PhoneGate, {
      t: (_es, en) => en,
      onSignedIn: () => {},
    }));

    assert.match(spanish, /Teléfono en la póliza/);
    assert.match(spanish, /Apellido en la póliza/);
    assert.match(english, /Phone number on your policy/);
    assert.match(english, /Last name on your policy/);
    assert.match(spanish, /type="tel" inputMode="tel"/);
    assert.match(spanish, /autoComplete="tel"/);
    assert.match(spanish, /href="tel:\+19039385626"/);
    assert.match(spanish, /https:\/\/wa\.me\/19039385626/);
    assert.match(spanish, /rel="noopener noreferrer"/);
    assert.doesNotMatch(spanish, /date of birth|verification code|one-time password/i);
  } finally {
    await vite.close();
  }
});
