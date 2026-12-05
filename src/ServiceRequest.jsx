import React, { useState } from 'react';

export default function ServiceRequest({ type, policy, loanNumber, t, lang, sample = false, onNavigate }) {
  const [choice, setChoice] = useState('');
  const [note, setNote] = useState('');
  const [smsUpdatesOptIn, setSmsUpdatesOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const [smsUpdatesEnabled, setSmsUpdatesEnabled] = useState(false);

  const isChange = type === 'change_insurance';
  const isRenew = type === 'renew_loan';
  const choices = isChange
    ? [['car', t('Agregar o quitar carro', 'Add or remove a car')], ['driver', t('Agregar o quitar conductor', 'Add or remove a driver')], ['address', t('Cambiar dirección', 'Change address')], ['coverage_other', t('Cobertura u otro cambio', 'Coverage or another change')]]
    : isRenew
      ? [['same', t('Mismo monto', 'Same amount')], ['more', t('Un poco más', 'Request more')]]
      : [];

  async function send(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (choices.length && !choice) {
      setError('choose');
      return;
    }
    if (sample) {
      setReference('TEST');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/requests', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_type: type,
          language: lang,
          policy_number: policy,
          ...(isChange ? { change_type: choice, note } : {}),
          ...(isRenew ? { renewal_type: choice, note, ...(loanNumber ? { loan_number: loanNumber } : {}) } : {}),
          ...(typeof __PUBLIC_NOTIFICATIONS_ENABLED__ !== 'undefined' && __PUBLIC_NOTIFICATIONS_ENABLED__
            ? { sms_updates_opt_in: smsUpdatesOptIn }
            : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true || typeof data.referenceCode !== 'string') throw Error();
      setReference(data.referenceCode);
      setSmsUpdatesEnabled(data.notificationsEnabled === true && data.smsUpdatesOptIn === true);
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  }

  if (sample && reference) {
    return <div className="panel" role="status"><h2>{t('Prueba completada', 'Test completed')}</h2><p>{t('Es una simulación. No se envió ni guardó ninguna solicitud.', 'This is a simulation. No request was sent or saved.')}</p></div>;
  }

  if (reference) {
    return (
      <div className="panel request-confirmation" role="status" aria-live="polite">
        <h2>{t('Recibimos su solicitud', 'We received your request')}</h2>
        <p>{t('La oficina la revisará. Enviar esta solicitud no cambia su póliza ni aprueba una renovación.', 'The office will review it. Submitting this request does not change your policy or approve a renewal.')}</p>
        <div className="data-row">
          <span>{t('Número de referencia', 'Reference number')}<strong dir="ltr">{reference}</strong></span>
          <span className="request-status-badge status-new">{t('Recibida', 'Received')}</span>
        </div>
        {isChange && <p>{t('El cambio solo entra en vigor cuando un agente se lo confirme.', 'A change takes effect only after an agent confirms it.')}</p>}
        {smsUpdatesEnabled && <p className="request-sms-note">{t('Aceptó recibir avisos solo sobre esta solicitud. Responda STOP para dejar de recibirlos.', 'You opted into texts only about this request. Reply STOP to stop updates.')}</p>}
        <p className="request-follow-up">{t('Puede revisar el avance en Mis solicitudes.', 'You can follow its progress under My requests.')}</p>
        {onNavigate && <button type="button" className="button secondary" onClick={() => onNavigate('/my-requests')}>{t('Ver mis solicitudes', 'View my requests')}</button>}
      </div>
    );
  }

  return (
    <form className="panel" onSubmit={send}>
      <h2>{isChange ? t('¿Qué necesita cambiar?', 'What do you need to change?') : isRenew ? t('¿Qué renovación necesita?', 'Which renewal do you need?') : t('Pedir mi tarjeta de seguro', 'Request my insurance card')}</h2>
      {choices.length > 0 && (
        <div className="choices">
          {choices.map(([value, label]) => (
            <button type="button" key={value} className={'choice ' + (choice === value ? 'chosen' : '')} aria-pressed={choice === value} onClick={() => { setChoice(value); setError(''); }}>
              {label}
            </button>
          ))}
        </div>
      )}
      {(isChange || isRenew) && <>
        <label htmlFor={'request-note-' + type}>{t('Detalles (opcional)', 'Details (optional)')}</label>
        <textarea id={'request-note-' + type} className="input" maxLength={1000} value={note} onInput={(event) => setNote(event.target.value)} />
        <small className="field-help">{t('No incluya números de Seguro Social, tarjetas de pago ni cuentas bancarias.', 'Do not include Social Security, payment card, or bank account numbers.')}</small>
      </>}
      {typeof __PUBLIC_NOTIFICATIONS_ENABLED__ !== 'undefined' && __PUBLIC_NOTIFICATIONS_ENABLED__ && !sample && (
        <label className="sms-opt-in">
          <input type="checkbox" checked={smsUpdatesOptIn} onChange={(event) => setSmsUpdatesOptIn(event.target.checked)} />
          <span>
            <strong>{t('Avisos por mensaje de texto (opcional)', 'Text updates (optional)')}</strong>
            <small>{t('Acepto recibir mensajes solo sobre esta solicitud. Pueden aplicarse tarifas. Puede responder STOP para dejar de recibir avisos.', 'I agree to receive texts only about this request. Message and data rates may apply. Reply STOP to stop updates.')}</small>
          </span>
        </label>
      )}
      {error && <div className="form-error" role="alert">{error === 'choose' ? t('Seleccione una opción.', 'Please choose an option.') : t('No se envió su solicitud. Inténtelo más tarde o llame a la oficina.', 'Your request was not sent. Try again later or call the office.')}</div>}
      <button className="button" disabled={busy}>
        {busy ? t('Enviando...', 'Sending...') : t('Enviar solicitud', 'Submit request')}
      </button>
    </form>
  );
}
