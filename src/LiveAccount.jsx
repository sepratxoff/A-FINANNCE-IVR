import React, { useState } from 'react';
import { Copy, Download, ExternalLink, Phone, MessageCircle, ChevronDown } from 'lucide-react';
import { safeHttps, safePhone, formatMoney, formatDate } from './live-utils.js';
import ServiceRequest from './ServiceRequest.jsx';
import CallbackRequest from './CallbackRequest.jsx';

const officePhone = '+19039385626';

function formatPolicyDates(policy, lang) {
  const start = formatDate(policy.effective_date, lang) || '—';
  const end = formatDate(policy.expiration_date, lang) || '—';
  return start + ' – ' + end;
}

function ContactOptions({ t, wa, route, lang, policyNumber, loanNumber, sample }) {
  return (
    <div className="panel account-help">
      <p>{t('Llame a la oficina o escríbanos por WhatsApp para recibir ayuda.', 'Call the office or message us on WhatsApp for help.')}</p>
      <a className="button" href={'tel:' + officePhone}>
        <Phone size={18} aria-hidden="true" />
        {t('Llamar a la oficina', 'Call the office')}
      </a>
      <a className="button secondary" href={wa} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={18} aria-hidden="true" />
        WhatsApp
      </a>
      <CallbackRequest
        t={t}
        lang={lang}
        sourceRoute={route}
        policyNumber={policyNumber}
        loanNumber={loanNumber}
        enabled={!sample && __PUBLIC_SERVICE_REQUESTS_ENABLED__}
      />
    </div>
  );
}

function PaymentExplainer({ t }) {
  return (
    <p className="payment-explainer">
      <ExternalLink size={16} aria-hidden="true" />
      <span>
        {t(
          'Se abrirá el sitio oficial de pago en una pestaña nueva. Regrese a esta pestaña cuando termine.',
          'The official payment site opens in a new tab. Return to this tab when you are done.'
        )}
      </span>
    </p>
  );
}

function CardLinks({ url, t }) {
  return (
    <section className="panel card-document" aria-labelledby="card-document-title">
      <h2 id="card-document-title">{t('Su tarjeta está lista', 'Your card is ready')}</h2>
      <p>{t('Puede verla o abrir el PDF para guardarlo en su teléfono.', 'View the card or open the PDF to save it to your phone.')}</p>
      <a className="button" href={url} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={17} aria-hidden="true" />
        {t('Ver tarjeta', 'View card')}
      </a>
      <a className="button secondary" href={url} target="_blank" rel="noopener noreferrer" download>
        <Download size={17} aria-hidden="true" />
        {t('Descargar tarjeta (PDF)', 'Download card (PDF)')}
      </a>
    </section>
  );
}

export default function LiveAccount({ route, session, t, wa, lang, sample = false, onNavigate }) {
  const [simulated, setSimulated] = useState(false);
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState('');
  const policies = Array.isArray(session.active_policies) ? session.active_policies : [];
  const loans = Array.isArray(session.active_loans) ? session.active_loans : [];
  const showLoan = ['pay-loan', 'renew-loan'].includes(route);
  const collection = showLoan ? loans : policies;
  const policy = policies[Math.min(index, policies.length - 1)];
  const loan = loans[Math.min(index, loans.length - 1)];
  const carrier = policy?.carriers || {};

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(''), 1800);
    } catch {
      setCopied('');
    }
  }

  if (!collection.length) {
    return (
      <>
        <div className="panel">
          <h2>
            {showLoan
              ? t('No encontramos un préstamo activo', 'We couldn’t find an active loan')
              : t('No encontramos una póliza activa', 'We couldn’t find an active policy')}
          </h2>
          <p>{t('Estamos aquí para ayudarle.', 'We’re here to help.')}</p>
        </div>
        {route === 'renew-loan' && (sample || __PUBLIC_SERVICE_REQUESTS_ENABLED__) && (
          <ServiceRequest type="renew_loan" loanNumber={loan?.loan_number} t={t} lang={lang} sample={sample} onNavigate={onNavigate} />
        )}
        <ContactOptions t={t} wa={wa} route={route} lang={lang} sample={sample} policyNumber={showLoan ? undefined : policy?.policy_number} loanNumber={showLoan ? loan?.loan_number : undefined} />
      </>
    );
  }

  if (route === 'pay-insurance') {
    return (
      <div className="insurance-policies">
        {policies.map((item, itemIndex) => (
          <InsurancePaymentPolicy
            key={(item.policy_number || 'policy') + '-' + itemIndex}
            policy={item}
            customer={session.customer}
            t={t}
            sample={sample}
            expandable={policies.length > 1}
            defaultOpen={itemIndex === 0}
            lang={lang}
          />
        ))}
        <ContactOptions t={t} wa={wa} route={route} lang={lang} sample={sample} policyNumber={showLoan ? undefined : policy?.policy_number} loanNumber={showLoan ? loan?.loan_number : undefined} />
      </div>
    );
  }

  const selector = collection.length > 1 && (
    <div
      className="choices policy-selector"
      role="group"
      aria-label={showLoan ? t('Seleccione un préstamo', 'Select a loan') : t('Seleccione una póliza', 'Select a policy')}
    >
      {collection.map((item, itemIndex) => (
        <button
          type="button"
          className={'choice ' + (index === itemIndex ? 'chosen' : '')}
          aria-pressed={index === itemIndex}
          key={(item.loan_number || item.policy_number || 'item') + itemIndex}
          onClick={() => setIndex(itemIndex)}
        >
          {showLoan ? item.loan_number : item.policy_number}
        </button>
      ))}
    </div>
  );

  if (showLoan) {
    const payment = safeHttps(loan.payment_checkout_url);
    const balance = formatMoney(loan.balance, lang);
    const minimumPayment = formatMoney(loan.min_payment, lang);
    return (
      <>
        {selector}
        <section className="panel">
          <div className="loan-heading-row">
            <div>
              <span className="mini-label">{t('SU PRÉSTAMO', 'YOUR LOAN')}</span>
              <h2>{loan.loan_number}</h2>
            </div>
            <button type="button" className="copy" aria-label={t('Copiar número de préstamo', 'Copy loan number')} onClick={() => copy(loan.loan_number)}>
              <Copy size={15} aria-hidden="true" />
              {copied === loan.loan_number ? t('¡Copiado!', 'Copied!') : t('Copiar', 'Copy')}
            </button>
          </div>
          {balance && (
            <div className="data-row">
              <span>{t('Saldo', 'Balance')}<strong>{balance}</strong></span>
            </div>
          )}
          {minimumPayment && (
            <div className="data-row">
              <span>{t('Pago mínimo registrado', 'Minimum payment on file')}<strong>{minimumPayment}</strong></span>
            </div>
          )}
          {loan.next_due_date && (
            <div className="data-row">
              <span>{t('Próximo pago', 'Next payment')}<strong>{formatDate(loan.next_due_date, lang) || loan.next_due_date}</strong></span>
            </div>
          )}
        </section>
        {route === 'renew-loan' && loan.renewal_eligible === true && (
          <div className="notice renewal-guidance">
            {t('Nuestros datos indican que puede consultar una renovación. La oficina confirmará la elegibilidad y los términos; enviar una solicitud no es aprobación.', 'Our records indicate you can ask about a renewal. The office will confirm eligibility and terms; submitting a request is not an approval.')}
          </div>
        )}
        {route === 'renew-loan' && loan.renewal_eligible === false && (
          <div className="notice renewal-guidance">
            {t('Nuestros datos no muestran una renovación disponible por ahora. Si cree que hay un error, puede pedir una revisión; la oficina confirmará sus opciones.', 'Our records do not show a renewal available right now. If you think this is an error, you can request a review; the office will confirm your options.')}
          </div>
        )}

        {route === 'renew-loan' && (sample || __PUBLIC_SERVICE_REQUESTS_ENABLED__) && (
          <ServiceRequest type="renew_loan" loanNumber={loan?.loan_number} t={t} lang={lang} sample={sample} onNavigate={onNavigate} />
        )}
        {route === 'pay-loan' && sample ? (
          <button type="button" className="button" onClick={() => setSimulated(true)}>
            {t('Probar pago', 'Test payment')}
          </button>
        ) : route === 'pay-loan' && payment ? (
          <>
            <PaymentExplainer t={t} />
            <a className="button" href={payment} target="_blank" rel="noopener noreferrer">
              {t('Ir a pagar préstamo', 'Go to loan payment')}
              <ExternalLink size={17} aria-hidden="true" />
            </a>
          </>
        ) : route === 'pay-loan' || (!sample && !__PUBLIC_SERVICE_REQUESTS_ENABLED__) ? (
          <div className="notice">
            {route === 'renew-loan'
              ? t('Para consultar sobre una renovación, comuníquese con nuestra oficina.', 'To ask about a renewal, contact our office.')
              : t('El pago en línea no está disponible.', 'Online payment is unavailable.')}
          </div>
        ) : null}
        {simulated && (
          <div className="notice" role="status">
            {t('Pago de prueba: no se procesó ningún pago.', 'Test payment: no payment was processed.')}
          </div>
        )}
        <ContactOptions t={t} wa={wa} route={route} lang={lang} sample={sample} policyNumber={showLoan ? undefined : policy?.policy_number} loanNumber={showLoan ? loan?.loan_number : undefined} />
      </>
    );
  }

  const portal = safeHttps(carrier.customer_portal_url);
  const cardUrl = safeHttps(policy.id_card_pdf_url);
  const rows = [
    ['policy_number', t('Número de póliza', 'Policy number'), policy.policy_number],
    ['zip', t('Código postal (ZIP)', 'ZIP code'), session.customer?.zip],
    ['last_name', t('Apellido', 'Last name'), session.customer?.last_name],
  ].filter(([, , value]) => typeof value === 'string' && value.trim());

  return (
    <>
      {selector}
      <section className="panel">
        <div className="panel-top">
          <div>
            <span className="mini-label">{t('SU PÓLIZA', 'YOUR POLICY')}</span>
            <h2>{carrier.carrier_name || t('Aseguradora', 'Insurance company')}</h2>
            {session.customer?.first_name && <p>{t('Hola, ', 'Hello, ')}{session.customer.first_name}</p>}
          </div>
          <span className="status">{t('Activa', 'Active')}</span>
        </div>
        {rows.map(([key, label, value]) => (
          <div className="data-row" key={key}>
            <span>{label}<strong>{value}</strong></span>
            <button
              type="button"
              className="copy"
              aria-label={t('Copiar ', 'Copy ') + label}
              onClick={() => copy(value)}
            >
              <Copy size={15} aria-hidden="true" />
              {copied === value ? t('¡Copiado!', 'Copied!') : t('Copiar', 'Copy')}
            </button>
          </div>
        ))}
        {(route === 'insurance-card' || route === 'pay-insurance') && (
          <div className="data-row">
            <span>{t('Vigencia', 'Policy dates')}<strong>{formatPolicyDates(policy, lang)}</strong></span>
          </div>
        )}
      </section>

      {route === 'insurance-card' && (
        cardUrl ? (
          <CardLinks url={cardUrl} t={t} />
        ) : (
          <>
            {(sample || __PUBLIC_SERVICE_REQUESTS_ENABLED__) ? (
              <ServiceRequest
                key={policy.policy_number}
                type="id_card_request"
                policy={policy.policy_number}
                t={t}
                lang={lang}
                sample={sample}
                onNavigate={onNavigate}
              />
            ) : (
              <div className="notice">
                {t('La tarjeta no está disponible para verla aquí. Llámenos o escríbanos para solicitar una copia.', 'Your card is not available to view here. Call or message us to request a copy.')}
              </div>
            )}
          </>
        )
      )}
      {route === 'insurance-card' && portal && (
        <a className="button secondary" href={portal} target="_blank" rel="noopener noreferrer">
          {t('Abrir portal de mi aseguradora', 'Open insurance company portal')}
          <ExternalLink size={17} aria-hidden="true" />
        </a>
      )}
      {route === 'change-insurance' && (
        (sample || __PUBLIC_SERVICE_REQUESTS_ENABLED__) ? (
          <ServiceRequest
            key={policy.policy_number}
            type="change_insurance"
            policy={policy.policy_number}
            t={t}
            lang={lang}
            sample={sample}
            onNavigate={onNavigate}
          />
        ) : (
          <div className="notice">
            {t(
              'Para solicitar un cambio, comuníquese con nuestra oficina. El cambio estará activo cuando un agente se lo confirme.',
              'To request a change, contact our office. The change is active only after an agent confirms it.'
            )}
          </div>
        )
      )}
      <ContactOptions t={t} wa={wa} route={route} lang={lang} sample={sample} policyNumber={showLoan ? undefined : policy?.policy_number} loanNumber={showLoan ? loan?.loan_number : undefined} />
    </>
  );
}

function InsurancePaymentPolicy({ policy, customer, t, sample, expandable, defaultOpen, lang }) {
  const [copied, setCopied] = useState('');
  const carrier = policy.carriers || {};
  const payment = safeHttps(carrier.customer_payment_url);
  const paymentPhone = safePhone(carrier.payment_phone);
  const rows = [
    ['policy_number', t('Número de póliza', 'Policy number'), policy.policy_number],
    ['zip', t('Código postal (ZIP)', 'ZIP code'), customer?.zip],
    ['last_name', t('Apellido', 'Last name'), customer?.last_name],
  ].filter(([, , value]) => typeof value === 'string' && value.trim());

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(''), 1800);
    } catch {
      setCopied('');
    }
  }

  const heading = (
    <span className="policy-heading-copy">
      <span className="mini-label">{t('SU PÓLIZA', 'YOUR POLICY')}</span>
      <strong>{carrier.carrier_name || t('Aseguradora', 'Insurance company')}</strong>
      <small>{policy.policy_number || t('Número de póliza no disponible', 'Policy number unavailable')}</small>
    </span>
  );

  const content = (
    <div className="policy-content">
      <div className="panel-top">
        <div>{customer?.first_name && <p>{t('Hola, ', 'Hello, ')}{customer.first_name}</p>}</div>
        <span className="status">{t('Activa', 'Active')}</span>
      </div>
      {rows.map(([key, label, value]) => (
        <div className="data-row" key={key}>
          <span>{label}<strong>{value}</strong></span>
          <button
            type="button"
            className="copy"
            aria-label={t('Copiar ', 'Copy ') + label}
            onClick={() => copy(value)}
          >
            <Copy size={15} aria-hidden="true" />
            {copied === value ? t('¡Copiado!', 'Copied!') : t('Copiar', 'Copy')}
          </button>
        </div>
      ))}
      <div className="data-row">
        <span>{t('Vigencia', 'Policy dates')}<strong>{formatPolicyDates(policy, lang)}</strong></span>
      </div>

      {payment && sample && (
        <div className="notice">
          {t(
            'Esta póliza es ficticia. El sitio de Alinsco se abrirá en otra pestaña; no ingrese datos bancarios para esta prueba.',
            'This is a fictional policy. The Alinsco site opens in a new tab; do not enter payment details for this test.'
          )}
        </div>
      )}
      {payment ? (
        <>
          {!sample && (
            <p className="payment-destination">
              {t('El pago se realiza en el sitio oficial de su aseguradora, no en Greenlite.', 'Payment takes place on your insurer’s official site, not Greenlite.')}
            </p>
          )}
          <PaymentExplainer t={t} />
          <a className="button" href={payment} target="_blank" rel="noopener noreferrer">
            {sample ? t('Abrir sitio de la aseguradora', 'Open insurance company website') : t('Ir a pagar mi seguro', 'Continue to insurance payment')}
            <ExternalLink size={17} aria-hidden="true" />
          </a>
        </>
      ) : (
        <div className="notice">
          {t('El pago en línea no está disponible para esta póliza. Llámenos o escríbanos para recibir ayuda.', 'Online payment is unavailable for this policy. Call or message us for help.')}
        </div>
      )}
      {paymentPhone && (
        <a className="button secondary" href={'tel:' + paymentPhone}>
          <Phone size={18} aria-hidden="true" />
          {t('Pagar por teléfono', 'Pay by phone')}
        </a>
      )}
    </div>
  );

  return expandable ? (
    <details className="policy-accordion" open={defaultOpen || undefined}>
      <summary>
        {heading}
        <ChevronDown className="policy-chevron" size={22} aria-hidden="true" />
      </summary>
      {content}
    </details>
  ) : (
    <section className="policy-accordion">
      <div className="policy-heading">{heading}</div>
      {content}
    </section>
  );
}
