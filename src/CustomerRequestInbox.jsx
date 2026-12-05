import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ClipboardList } from 'lucide-react';

const typeKeys = {
  change_insurance: ['Cambio de seguro', 'Insurance change'],
  renew_loan: ['Renovación de préstamo', 'Loan renewal'],
  id_card_request: ['Tarjeta de seguro', 'Insurance card'],
};

const statusKeys = {
  new: ['Recibida', 'Received'],
  in_progress: ['En revisión', 'In review'],
  completed: ['Completada', 'Completed'],
};

function requestDate(value, lang) {
  if (typeof value !== 'string') return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

export default function CustomerRequestInbox({ t, lang, enabled = true }) {
  const [state, setState] = useState({ status: 'idle', requests: [], notificationsEnabled: false });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (initial = false) => {
    if (initial) setState((previous) => ({ ...previous, status: 'loading' }));
    setRefreshing(true);
    try {
      const response = await fetch('/api/requests', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(response.status === 401 ? 'authentication_required' : 'unavailable');
      const data = await response.json();
      if (data.ok !== true || !Array.isArray(data.requests)) throw new Error('unavailable');
      setState({
        status: 'loaded',
        requests: data.requests,
        notificationsEnabled: data.notificationsEnabled === true,
      });
    } catch {
      setState((previous) => ({ ...previous, status: 'error' }));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) load(true);
  }, [enabled, load]);

  if (!enabled) {
    return (
      <div className="panel" role="status">
        <h2>{t('Las solicitudes aún no están disponibles', 'Requests are not available yet')}</h2>
        <p>{t('Llame a nuestra oficina y con gusto le ayudaremos.', 'Call our office and we’ll be happy to help.')}</p>
      </div>
    );
  }

  return (
    <section className="request-inbox" aria-labelledby="my-requests-title">
      <div className="request-inbox-heading">
        <div>
          <div className="eyebrow">{t('SEGUIMIENTO', 'REQUEST TRACKING')}</div>
          <h2 id="my-requests-title">{t('Mis solicitudes', 'My requests')}</h2>
          <p>{t('Vea aquí el avance de sus solicitudes.', 'Check the progress of your requests here.')}</p>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={() => load(false)}
          disabled={refreshing}
          aria-label={t('Actualizar solicitudes', 'Refresh requests')}
        >
          <RefreshCw size={18} aria-hidden="true" className={refreshing ? 'is-spinning' : ''} />
        </button>
      </div>

      {state.status === 'loading' && <div className="panel" role="status">{t('Cargando sus solicitudes...', 'Loading your requests...')}</div>}
      {state.status === 'error' && (
        <div className="panel" role="alert">
          <p>{t('No pudimos cargar sus solicitudes. Revise su conexión e inténtelo de nuevo.', 'We could not load your requests. Check your connection and try again.')}</p>
          <button type="button" className="text-button" onClick={() => load(true)}>{t('Intentar de nuevo', 'Try again')}</button>
        </div>
      )}
      {state.status === 'loaded' && state.requests.length === 0 && (
        <div className="panel request-empty">
          <span className="round-icon"><ClipboardList size={23} aria-hidden="true" /></span>
          <h3>{t('Todavía no hay solicitudes', 'No requests yet')}</h3>
          <p>{t('Cuando envíe una solicitud, podrá revisar su estado aquí.', 'After you submit a request, you can follow its status here.')}</p>
        </div>
      )}
      {state.status === 'loaded' && state.requests.length > 0 && (
        <div className="request-list">
          {state.requests.map((request) => {
            const status = statusKeys[request.status] || statusKeys.new;
            const type = typeKeys[request.requestType] || ['Solicitud', 'Request'];
            const progress = request.status === 'completed' ? 3 : request.status === 'in_progress' ? 2 : 1;
            return (
              <article className="panel request-status-card" key={request.referenceCode}>
                <div className="request-card-top">
                  <div>
                    <span className="mini-label">{t('REFERENCIA', 'REFERENCE')}</span>
                    <strong className="request-reference" dir="ltr">{request.referenceCode}</strong>
                  </div>
                  <span className={'request-status-badge status-' + request.status}>{t(status[0], status[1])}</span>
                </div>
                <h3>{t(type[0], type[1])}</h3>
                <div className="request-progress" aria-label={t('Avance de la solicitud', 'Request progress')}>
                  {[1, 2, 3].map((step) => (
                    <span key={step} className={step <= progress ? 'complete' : ''} aria-hidden="true" />
                  ))}
                </div>
                <p className="request-status-copy">
                  {request.status === 'new'
                    ? t('Su solicitud está en la cola de la oficina.', 'Your request is in the office queue.')
                    : request.status === 'in_progress'
                      ? t('Un agente está revisando su solicitud.', 'An agent is reviewing your request.')
                      : t('La oficina marcó esta solicitud como completada.', 'The office marked this request complete.')}
                </p>
                <div className="request-time-row">
                  <span>{t('Enviada', 'Submitted')}<strong>{requestDate(request.createdAt, lang)}</strong></span>
                  <span>{t('Actualizada', 'Updated')}<strong>{requestDate(request.updatedAt || request.createdAt, lang)}</strong></span>
                </div>
                {state.notificationsEnabled && request.smsUpdatesOptIn && (
                  <p className="request-sms-note">{t('Activó avisos por mensaje de texto para esta solicitud.', 'You opted into text updates for this request.')}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
