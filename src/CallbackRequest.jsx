import React, { useState } from 'react';
import { CalendarClock, PhoneCall } from 'lucide-react';

const callbackWindows = [
  ['morning', 'Por la mañana', 'Morning'],
  ['afternoon', 'Por la tarde', 'Afternoon'],
  ['anytime', 'Cualquier horario', 'Any time'],
];

export default function CallbackRequest({ t, lang, sourceRoute, policyNumber, loanNumber, enabled = true }) {
  const [open, setOpen] = useState(false);
  const [windowChoice, setWindowChoice] = useState('anytime');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');

  if (!enabled) return null;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/callback-requests', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_route: sourceRoute,
          policy_number: policyNumber || null,
          loan_number: loanNumber || null,
          preferred_callback_window: windowChoice,
          customer_message: message,
          language: lang,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true || typeof data.referenceCode !== 'string') throw new Error('unavailable');
      setReference(data.referenceCode);
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="callback-request">
      {!open ? (
        <button type="button" className="button secondary callback-open" onClick={() => setOpen(true)}>
          <CalendarClock size={18} aria-hidden="true" />
          {t('Solicitar que le llamemos', 'Request a call back')}
        </button>
      ) : reference ? (
        <div className="panel callback-confirmation" role="status" aria-live="polite">
          <h3>{t('Solicitud de llamada recibida', 'Callback request received')}</h3>
          <p>{t('La oficina revisará su horario preferido y confirmará la disponibilidad. Esta no es una cita confirmada.', 'The office will review your preferred time and confirm availability. This is not a confirmed appointment.')}</p>
          <strong className="request-reference" dir="ltr">{reference}</strong>
          <button type="button" className="text-button" onClick={() => { setOpen(false); setReference(''); setMessage(''); }}>
            {t('Listo', 'Done')}
          </button>
        </div>
      ) : (
        <form className="panel callback-form" onSubmit={submit}>
          <div className="callback-heading">
            <PhoneCall size={20} aria-hidden="true" />
            <div>
              <h3>{t('¿Cuándo prefiere que le llamemos?', 'When would you prefer a call?')}</h3>
              <p>{t('Usaremos el teléfono verificado de su cuenta.', 'We’ll use the verified phone on your account.')}</p>
            </div>
          </div>
          <label htmlFor="callback-window">{t('Horario preferido', 'Preferred time')}</label>
          <select id="callback-window" className="input" value={windowChoice} onChange={(event) => setWindowChoice(event.target.value)}>
            {callbackWindows.map(([value, es, en]) => <option key={value} value={value}>{t(es, en)}</option>)}
          </select>
          <label htmlFor="callback-message">{t('¿En qué podemos ayudarle? (opcional)', 'What can we help with? (optional)')}</label>
          <textarea
            id="callback-message"
            className="input"
            maxLength={1000}
            value={message}
            onInput={(event) => setMessage(event.target.value)}
            placeholder={t('No incluya números de Seguro Social, tarjetas de pago ni cuentas bancarias.', 'Do not include Social Security, payment card, or bank account numbers.')}
          />
          <small className="field-help">{t('Su solicitud incluirá esta página y los datos relevantes de su cuenta para que el equipo pueda ayudarle.', 'Your request includes this page and relevant account context so our team can help.')}</small>
          {error && <div className="form-error" role="alert">{t('No se pudo enviar la solicitud. Inténtelo de nuevo o llame a la oficina.', 'We could not send your request. Try again or call the office.')}</div>}
          <button className="button" disabled={busy}>
            {busy ? t('Enviando...', 'Sending...') : t('Solicitar llamada', 'Request callback')}
          </button>
          <button type="button" className="text-button callback-cancel" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>
            {t('Cancelar', 'Cancel')}
          </button>
        </form>
      )}
    </section>
  );
}
