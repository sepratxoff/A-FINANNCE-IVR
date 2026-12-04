import React from 'react';

const policies = [
  {
    href: 'https://app.termly.io/policy-viewer/policy.html?policyUUID=b6618b71-7f52-44ed-b39d-8f5d7cbf1dac',
    spanish: 'Política de privacidad',
    english: 'Privacy Policy'
  },
  {
    href: 'https://app.termly.io/policy-viewer/policy.html?policyUUID=824504d7-d8c3-47d6-8e4d-c0cdc5dbd32b',
    spanish: 'Términos y condiciones',
    english: 'Terms & Conditions'
  },
  {
    href: 'https://files.greenliteinsurance.com/share/G5hfdnCEVXA6zbmF081f',
    spanish: 'Política de cookies',
    english: 'Cookie Policy'
  }
];

export default function LegalLinks({t}) {
  return (
    <nav className="legal-links" aria-label={t('Enlaces legales', 'Legal links')}>
      {policies.map(({href, spanish, english}) => (
        <a key={href} href={href} target="_blank" rel="noopener noreferrer">
          {t(spanish, english)}
        </a>
      ))}
    </nav>
  );
}
