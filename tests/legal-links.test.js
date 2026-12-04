import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';

const policyUrls = [
  'https://app.termly.io/policy-viewer/policy.html?policyUUID=b6618b71-7f52-44ed-b39d-8f5d7cbf1dac',
  'https://app.termly.io/policy-viewer/policy.html?policyUUID=824504d7-d8c3-47d6-8e4d-c0cdc5dbd32b',
  'https://files.greenliteinsurance.com/share/G5hfdnCEVXA6zbmF081f'
];

test('legal footer renders all supplied policy links and localized labels', async () => {
  const vite = await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
  try {
    const {default:LegalLinks} = await vite.ssrLoadModule('/src/LegalLinks.jsx');
    const spanish = renderToStaticMarkup(React.createElement(LegalLinks, {t: (es) => es}));
    const english = renderToStaticMarkup(React.createElement(LegalLinks, {t: (_es, en) => en}));

    assert.match(spanish, /aria-label="Enlaces legales"/);
    assert.match(english, /aria-label="Legal links"/);
    for (const url of policyUrls) {
      assert.ok(spanish.includes(url));
      assert.ok(english.includes(url));
    }
    for (const label of ['Política de privacidad', 'Términos y condiciones', 'Política de cookies']) {
      assert.ok(spanish.includes(label));
    }
    for (const label of ['Privacy Policy', 'Terms &amp; Conditions', 'Cookie Policy']) {
      assert.ok(english.includes(label));
    }
    assert.equal((spanish.match(/target="_blank"/g) || []).length, 3);
    assert.equal((spanish.match(/rel="noopener noreferrer"/g) || []).length, 3);
  } finally {
    await vite.close();
  }
});
