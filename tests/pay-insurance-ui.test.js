import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('insurance payments render independent policy panels and safe fallbacks', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: LiveAccount } = await vite.ssrLoadModule('/src/LiveAccount.jsx');
    const t = (es) => es;
    const render = (policies) => renderToStaticMarkup(React.createElement(LiveAccount, {
      route: 'pay-insurance',
      session: { customer: { first_name: 'Test', last_name: 'Example', zip: '75670' }, active_policies: policies },
      t,
      wa: 'https://wa.me/19039385626',
      lang: 'es',
    }));

    const html = render([
      { policy_number: 'P1', carriers: { carrier_name: 'Carrier One', customer_payment_url: 'https://one.example/pay' } },
      { policy_number: 'P2', carriers: { carrier_name: 'Carrier Two', customer_payment_url: 'https://two.example/pay' } },
    ]);
    assert.equal((html.match(/<details /g) || []).length, 2);
    assert.match(html, /<details class="policy-accordion" open=""/);
    assert.match(html, /Carrier One/);
    assert.match(html, /Carrier Two/);
    assert.match(html, /https:\/\/one\.example\/pay/);
    assert.match(html, /https:\/\/two\.example\/pay/);
    assert.match(html, /Se abrirá el sitio oficial de pago en una pestaña nueva/);
    assert.match(html, /target="_blank" rel="noopener noreferrer"/);
    assert.equal((html.match(/75670/g) || []).length, 2);

    const one = render([{ policy_number: 'ONLY', carriers: { carrier_name: 'Single Carrier', customer_payment_url: 'https://one.example/pay' } }]);
    assert.doesNotMatch(one, /<details /);
    assert.match(one, /Single Carrier/);
    assert.match(one, /https:\/\/one\.example\/pay/);
    assert.match(one, /75670/);

    const missing = render([]);
    assert.doesNotMatch(missing, /<details /);
    assert.match(missing, /No encontramos una póliza activa/);
    assert.match(missing, /tel:\+19039385626/);
    assert.match(missing, /wa\.me/);

    const bad = render([{ policy_number: 'P3', carriers: { customer_payment_url: 'javascript:alert(1)' } }]);
    assert.doesNotMatch(bad, /javascript:/);
    assert.match(bad, /El pago en línea no está disponible/);

    const card = renderToStaticMarkup(React.createElement(LiveAccount, {
      route: 'insurance-card',
      session: {
        customer: { first_name: 'Test', last_name: 'Example', zip: '75670' },
        active_policies: [{
          policy_number: 'CARD-1',
          effective_date: '2026-01-01',
          expiration_date: '2027-01-01',
          id_card_pdf_url: 'https://files.example/card.pdf',
          carriers: { carrier_name: 'Carrier One' },
        }],
      },
      t,
      wa: 'https://wa.me/19039385626',
      lang: 'es',
    }));
    assert.match(card, /Ver tarjeta/);
    assert.match(card, /Descargar tarjeta \(PDF\)/);
    assert.match(card, /https:\/\/files\.example\/card\.pdf/);
    assert.match(card, /target="_blank" rel="noopener noreferrer" download(?:="")?/);
    assert.match(card, /1 ene 2026/);

    const unsafeCard = renderToStaticMarkup(React.createElement(LiveAccount, {
      route: 'insurance-card',
      session: { customer: {}, active_policies: [{ policy_number: 'CARD-2', id_card_pdf_url: 'javascript:alert(1)', carriers: {} }] },
      t,
      wa: 'https://wa.me/19039385626',
      lang: 'es',
    }));
    assert.doesNotMatch(unsafeCard, /javascript:/);
    assert.doesNotMatch(unsafeCard, /Descargar tarjeta/);
    assert.match(unsafeCard, /La tarjeta no está disponible/);
  } finally {
    await vite.close();
  }
});

test('loan payment and renewal screens clarify amounts and agent review without a carrier preflight', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: LiveAccount } = await vite.ssrLoadModule('/src/LiveAccount.jsx');
    const t = (es) => es;
    const session = {
      customer: { first_name: 'Test', last_name: 'Example', zip: '75670' },
      active_policies: [],
      active_loans: [{
        loan_number: 'LN-100',
        balance: '1000.5',
        min_payment: '75',
        next_due_date: '2026-12-10',
        renewal_eligible: false,
        payment_checkout_url: 'https://lender.example/pay',
      }],
    };
    const payment = renderToStaticMarkup(React.createElement(LiveAccount, {
      route: 'pay-loan', session, t, wa: 'https://wa.me/19039385626', lang: 'es',
    }));
    assert.match(payment, /Pago mínimo registrado/);
    assert.match(payment, /\$1,000\.50/);
    assert.match(payment, /Próximo pago/);
    assert.match(payment, /Copiar número de préstamo/);
    assert.match(payment, /https:\/\/lender\.example\/pay/);
    assert.match(payment, /target="_blank" rel="noopener noreferrer"/);
    assert.doesNotMatch(payment, /what you.ll need|you.re leaving greenlite|preflight/i);

    const renewal = renderToStaticMarkup(React.createElement(LiveAccount, {
      route: 'renew-loan', session, t, wa: 'https://wa.me/19039385626', lang: 'es',
    }));
    assert.match(renewal, /Nuestros datos no muestran una renovación disponible por ahora/);
    assert.match(renewal, /la oficina confirmará sus opciones/);
    assert.match(renewal, /contacte|comuníquese con nuestra oficina/i);
  } finally {
    await vite.close();
  }
});
