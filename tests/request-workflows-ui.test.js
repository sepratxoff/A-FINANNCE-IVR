import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));

test('request form gives a clear Spanish-first confirmation, privacy note, and status shortcut', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: ServiceRequest } = await vite.ssrLoadModule('/src/ServiceRequest.jsx');
    const html = render(ServiceRequest, {
      type: 'change_insurance', policy: 'TX-1', lang: 'es', t: (es) => es, onNavigate: () => {},
    });
    assert.match(html, /¿Qué necesita cambiar\?/);
    assert.match(html, /Agregar o quitar carro/);
    assert.match(html, /Detalles \(opcional\)/);
    assert.match(html, /No incluya números de Seguro Social, tarjetas de pago ni cuentas bancarias/);
    assert.match(html, /Enviar solicitud/);
    assert.doesNotMatch(html, /carrier checklist|leaving Greenlite|what you.ll need/i);
    assert.doesNotMatch(html, /Avisos por mensaje/);
  } finally {
    await vite.close();
  }
});

test('request text consent is explicit and localized when notifications are enabled', async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
    define: { __PUBLIC_NOTIFICATIONS_ENABLED__: 'true' },
  });
  try {
    const { default: ServiceRequest } = await vite.ssrLoadModule('/src/ServiceRequest.jsx');
    const spanish = render(ServiceRequest, {
      type: 'id_card_request', policy: 'TX-2', lang: 'es', t: (es) => es,
    });
    const english = render(ServiceRequest, {
      type: 'id_card_request', policy: 'TX-2', lang: 'en', t: (_es, en) => en,
    });
    assert.match(spanish, /Avisos por mensaje de texto \(opcional\)/);
    assert.match(spanish, /Pueden aplicarse tarifas/);
    assert.match(spanish, /responder STOP/i);
    assert.match(spanish, /type="checkbox"/);
    assert.doesNotMatch(spanish, /type="checkbox" checked/);
    assert.match(english, /Text updates \(optional\)/);
    assert.match(english, /Message and data rates may apply/);
    assert.match(english, /Reply STOP/);
  } finally {
    await vite.close();
  }
});

test('customer request tracker and staff queue are bilingual and do not read data during initial render', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { default: CustomerRequestInbox } = await vite.ssrLoadModule('/src/CustomerRequestInbox.jsx');
    const { default: StaffRequestQueue } = await vite.ssrLoadModule('/src/StaffRequestQueue.jsx');
    const { default: CallbackRequest } = await vite.ssrLoadModule('/src/CallbackRequest.jsx');
    const customer = render(CustomerRequestInbox, { t: (es) => es, lang: 'es', enabled: true });
    const staff = render(StaffRequestQueue, { t: (es) => es, lang: 'es' });
    const callbackSpanish = render(CallbackRequest, { t: (es) => es, lang: 'es', sourceRoute: 'renew-loan', loanNumber: 'LN-101', enabled: true });
    const callbackEnglish = render(CallbackRequest, { t: (_es, en) => en, lang: 'en', sourceRoute: 'renew-loan', loanNumber: 'LN-101', enabled: true });
    assert.match(customer, /Mis solicitudes/);
    assert.match(customer, /Vea aquí el avance/);
    assert.match(customer, /Actualizar solicitudes/);
    assert.match(staff, /Verificando acceso del equipo/);
    assert.doesNotMatch(staff, /Clave privada del equipo|GREENLITE_STAFF_API_TOKEN/);
    assert.match(callbackSpanish, /Solicitar que le llamemos/);
    assert.match(callbackEnglish, /Request a call back/);
    assert.doesNotMatch(callbackSpanish, /appointment is confirmed|cita confirmada/);
  } finally {
    await vite.close();
  }
});
