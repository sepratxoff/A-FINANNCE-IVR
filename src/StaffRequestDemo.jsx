import React, { useMemo, useState } from 'react';
import { ArrowLeft, ClipboardList, RotateCcw, Search, ShieldCheck } from 'lucide-react';

const statuses = [
  ['new', 'Nueva', 'New'],
  ['in_progress', 'En revisión', 'In progress'],
  ['completed', 'Completada', 'Completed'],
];
const priorities = [
  ['low', 'Baja', 'Low'],
  ['normal', 'Normal', 'Normal'],
  ['high', 'Alta', 'High'],
  ['urgent', 'Urgente', 'Urgent'],
];
const requestText = {
  change_insurance: ['Cambio de seguro', 'Insurance change'],
  renew_loan: ['Renovación de préstamo', 'Loan renewal'],
  id_card_request: ['Tarjeta de seguro', 'Insurance card'],
  callback: ['Solicitud de llamada', 'Callback request'],
};
const routeText = {
  home: ['Inicio', 'Home'],
  'pay-insurance': ['Pago de seguro', 'Insurance payment'],
  'renew-loan': ['Renovación de préstamo', 'Loan renewal'],
  'pay-loan': ['Pago de préstamo', 'Loan payment'],
  'apply-loan': ['Opciones de préstamo', 'Loan options'],
  faq: ['Preguntas frecuentes', 'Frequently asked questions'],
  'change-insurance': ['Cambio de seguro', 'Insurance change'],
  'insurance-card': ['Tarjeta de seguro', 'Insurance card'],
};
const detailText = {
  car: ['Agregar o quitar vehículo', 'Add or remove a vehicle'],
  driver: ['Agregar o quitar conductor', 'Add or remove a driver'],
  address: ['Cambiar dirección', 'Change address'],
  coverage_other: ['Cobertura u otro cambio', 'Coverage or another change'],
  same: ['Mismo monto', 'Same amount'],
  more: ['Solicitar un monto mayor', 'Request a higher amount'],
};
const callbackWindowText = {
  morning: ['Por la mañana', 'Morning'],
  afternoon: ['Por la tarde', 'Afternoon'],
  anytime: ['Cualquier horario', 'Any time'],
};
const DEMO_ME = 'demo-morgan';
const demoStaff = [
  { id: DEMO_ME, displayName: 'Morgan Demo' },
  { id: 'demo-taylor', displayName: 'Taylor Demo' },
];

function makeDemoTickets() {
  return [
    {
      id: 'DEMO-1001', ticket_type: 'callback', request_type: 'callback',
      customer_name: 'Jamie Sample', phone_e164: '+19035550101', source_route: 'renew-loan',
      policy_number: 'POLICY-DEMO-101', carrier_slug: null, loan_number: 'LOAN-DEMO-201',
      preferred_callback_window: 'morning', customer_message: 'I have a question about my renewal options.',
      language: 'en', payload: {}, context_snapshot: { loan_type: 'Auto', renewal_eligible: true },
      status: 'new', priority: 'normal', assigned_staff_id: '',
      created_at: '2026-12-03T15:15:00.000Z', updated_at: '2026-12-03T15:15:00.000Z',
      notes: [{ id: 'demo-note-1001', staffName: 'Morgan Demo', body: 'Example internal note. This is fictional.', created_at: '2026-12-03T15:25:00.000Z' }],
      events: [{ id: 'demo-event-1001', staffName: null, event_type: 'created', created_at: '2026-12-03T15:15:00.000Z' }],
    },
    {
      id: 'DEMO-1002', ticket_type: 'service_request', request_type: 'renew_loan',
      customer_name: 'Riley Example', phone_e164: '+19035550102', source_route: 'renew-loan',
      policy_number: 'POLICY-DEMO-102', carrier_slug: 'Demo carrier', loan_number: 'LOAN-DEMO-202',
      preferred_callback_window: null, customer_message: 'Please review the sample renewal request.',
      language: 'en', payload: { renewal_type: 'same' }, context_snapshot: { loan_type: 'Auto', renewal_eligible: true },
      status: 'in_progress', priority: 'high', assigned_staff_id: DEMO_ME,
      created_at: '2026-12-02T17:45:00.000Z', updated_at: '2026-12-03T13:20:00.000Z',
      notes: [],
      events: [
        { id: 'demo-event-1002a', staffName: 'Morgan Demo', event_type: 'ticket_updated', created_at: '2026-12-03T13:20:00.000Z' },
        { id: 'demo-event-1002b', staffName: null, event_type: 'created', created_at: '2026-12-02T17:45:00.000Z' },
      ],
    },
    {
      id: 'DEMO-1003', ticket_type: 'service_request', request_type: 'change_insurance',
      customer_name: 'Casey Example', phone_e164: '+19035550103', source_route: 'change-insurance',
      policy_number: 'POLICY-DEMO-103', carrier_slug: 'Demo carrier', loan_number: null,
      preferred_callback_window: null, customer_message: 'This sample customer wants to update an address.',
      language: 'es', payload: { change_type: 'address' }, context_snapshot: {},
      status: 'new', priority: 'low', assigned_staff_id: 'demo-taylor',
      created_at: '2026-12-01T16:00:00.000Z', updated_at: '2026-12-01T16:00:00.000Z',
      notes: [],
      events: [{ id: 'demo-event-1003', staffName: null, event_type: 'created', created_at: '2026-12-01T16:00:00.000Z' }],
    },
    {
      id: 'DEMO-1004', ticket_type: 'service_request', request_type: 'id_card_request',
      customer_name: 'Jordan Sample', phone_e164: '+19035550104', source_route: 'insurance-card',
      policy_number: 'POLICY-DEMO-104', carrier_slug: 'Demo carrier', loan_number: null,
      preferred_callback_window: null, customer_message: 'Please send a sample insurance card request for review.',
      language: 'en', payload: {}, context_snapshot: {},
      status: 'completed', priority: 'normal', assigned_staff_id: DEMO_ME,
      created_at: '2026-11-30T14:30:00.000Z', updated_at: '2026-12-01T10:30:00.000Z',
      notes: [],
      events: [
        { id: 'demo-event-1004a', staffName: 'Taylor Demo', event_type: 'ticket_updated', created_at: '2026-12-01T10:30:00.000Z' },
        { id: 'demo-event-1004b', staffName: null, event_type: 'created', created_at: '2026-11-30T14:30:00.000Z' },
      ],
    },
  ];
}

function makeDrafts(tickets) {
  return Object.fromEntries(tickets.map((ticket) => [ticket.id, {
    status: ticket.status,
    priority: ticket.priority,
    assigned_staff_id: ticket.assigned_staff_id || '',
  }]));
}

function formatDate(value, lang) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

function label(t, table, value, fallback = ['—', '—']) {
  const pair = table[value] || fallback;
  return t(pair[0], pair[1]);
}

function eventText(t, eventType) {
  if (eventType === 'created') return t('creó el ticket', 'created the ticket');
  if (eventType === 'note_added') return t('agregó una nota de demostración', 'added a demo note');
  return t('actualizó el ticket', 'updated the ticket');
}

export default function StaffRequestDemo({ t, lang, onSignIn }) {
  const [tickets, setTickets] = useState(makeDemoTickets);
  const [drafts, setDrafts] = useState(() => makeDrafts(makeDemoTickets()));
  const [noteDrafts, setNoteDrafts] = useState({});
  const [filter, setFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState('');

  const visibleTickets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return tickets.filter((ticket) => {
      if (filter !== 'all' && ticket.status !== filter) return false;
      if (typeFilter !== 'all' && ticket.ticket_type !== typeFilter) return false;
      if (assignmentFilter === 'mine' && ticket.assigned_staff_id !== DEMO_ME) return false;
      if (!query) return true;
      return [ticket.customer_name, ticket.phone_e164, ticket.policy_number, ticket.loan_number,
        ticket.id, ticket.customer_message, ticket.source_route]
        .some((value) => String(value || '').toLocaleLowerCase().includes(query));
    });
  }, [tickets, filter, typeFilter, assignmentFilter, search]);

  function draftFor(ticket) {
    return drafts[ticket.id] || {
      status: ticket.status,
      priority: ticket.priority,
      assigned_staff_id: ticket.assigned_staff_id || '',
    };
  }

  function editDraft(ticket, field, value) {
    const current = draftFor(ticket);
    setDrafts((previous) => ({ ...previous, [ticket.id]: { ...current, [field]: value } }));
  }

  function saveChanges(ticket) {
    const draft = draftFor(ticket);
    const changedAt = new Date().toISOString();
    setTickets((previous) => previous.map((item) => item.id === ticket.id ? {
      ...item,
      ...draft,
      updated_at: changedAt,
      events: [{ id: 'demo-event-' + Date.now(), staffName: 'Morgan Demo', event_type: 'ticket_updated', created_at: changedAt }, ...item.events],
    } : item));
    setFeedback(t('Cambios aplicados solo a esta demostración.', 'Changes applied to this demo only.'));
  }

  function addNote(ticket) {
    const body = (noteDrafts[ticket.id] || '').trim();
    if (!body) return;
    const createdAt = new Date().toISOString();
    const id = 'demo-note-' + Date.now();
    setTickets((previous) => previous.map((item) => item.id === ticket.id ? {
      ...item,
      notes: [...item.notes, { id, staffName: 'Morgan Demo', body, created_at: createdAt }],
      events: [{ id: id + '-event', staffName: 'Morgan Demo', event_type: 'note_added', created_at: createdAt }, ...item.events],
    } : item));
    setNoteDrafts((previous) => ({ ...previous, [ticket.id]: '' }));
    setFeedback(t('Nota ficticia agregada solo a la demostración.', 'Sample note added to this demo only.'));
  }

  function resetDemo() {
    const fresh = makeDemoTickets();
    setTickets(fresh);
    setDrafts(makeDrafts(fresh));
    setNoteDrafts({});
    setFilter('all');
    setTypeFilter('all');
    setAssignmentFilter('all');
    setSearch('');
    setFeedback(t('Demostración reiniciada.', 'Demo reset.'));
  }

  return (
    <section className="staff-queue staff-demo" aria-labelledby="staff-demo-title">
      <div className="request-inbox-heading staff-dashboard-heading staff-demo-heading">
        <div>
          <div className="eyebrow">{t('VISTA DE DEMOSTRACIÓN', 'DEMO PREVIEW')}</div>
          <h1 id="staff-demo-title">{t('Atención del equipo', 'Staff support desk')}</h1>
          <p>{t('Pruebe los filtros, asignaciones, estados y notas con solicitudes de muestra.', 'Try the filters, assignments, statuses, and notes using sample requests.')}</p>
        </div>
        <div className="staff-demo-actions">
          <button type="button" className="text-button" onClick={resetDemo}>
            <RotateCcw size={16} aria-hidden="true" />{t('Reiniciar demo', 'Reset demo')}
          </button>
          {onSignIn && <button type="button" className="text-button" onClick={onSignIn}>
            <ClipboardList size={16} aria-hidden="true" />{t('Acceso del equipo', 'Staff sign-in')}
          </button>}
        </div>
      </div>

      <div className="staff-demo-notice" role="note">
        <ShieldCheck size={18} aria-hidden="true" />
        <p><strong>{t('Solo datos ficticios.', 'Fictional sample data only.')}</strong> {t(
          'No se consultan solicitudes reales ni se envían cambios al servidor. Todo lo que haga aquí se reinicia al salir o actualizar.',
          'No real tickets are loaded and changes are never sent to the server. Everything here resets when you leave or refresh.',
        )}</p>
      </div>

      <form className="panel staff-queue-controls staff-demo-controls" onSubmit={(event) => {
        event.preventDefault();
        setFeedback(t('Vista de muestra actualizada. No se consultó ningún servidor.', 'Sample view refreshed. No server was contacted.'));
      }}>
        <label htmlFor="demo-staff-status-filter">{t('Estado', 'Status')}</label>
        <select className="input" id="demo-staff-status-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="new">{t('Nuevas', 'New')}</option>
          <option value="in_progress">{t('En revisión', 'In progress')}</option>
          <option value="completed">{t('Completadas', 'Completed')}</option>
          <option value="all">{t('Todas', 'All')}</option>
        </select>
        <label htmlFor="demo-staff-type-filter">{t('Tipo', 'Ticket type')}</label>
        <select className="input" id="demo-staff-type-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
          <option value="all">{t('Todos los tipos', 'All types')}</option>
          <option value="callback">{t('Solicitudes de llamada', 'Callback requests')}</option>
          <option value="service_request">{t('Solicitudes de servicio', 'Service requests')}</option>
        </select>
        <label htmlFor="demo-staff-assignment-filter">{t('Asignación', 'Assignment')}</label>
        <select className="input" id="demo-staff-assignment-filter" value={assignmentFilter} onChange={(event) => setAssignmentFilter(event.target.value)}>
          <option value="all">{t('Todas las asignaciones', 'All assignments')}</option>
          <option value="mine">{t('Asignadas a mí (Morgan Demo)', 'Assigned to me (Morgan Demo)')}</option>
        </select>
        <label htmlFor="demo-staff-ticket-search">{t('Buscar', 'Search')}</label>
        <div className="staff-search-row">
          <Search size={17} aria-hidden="true" />
          <input
            className="input"
            id="demo-staff-ticket-search"
            type="search"
            value={search}
            onInput={(event) => setSearch(event.target.value)}
            placeholder={t('Nombre, teléfono o referencia', 'Name, phone, or reference')}
          />
        </div>
        <button className="button"><RotateCcw size={16} aria-hidden="true" />{t('Actualizar vista de muestra', 'Refresh sample view')}</button>
        {feedback && <p className="staff-demo-feedback" role="status">{feedback}</p>}
        <p className="staff-privacy-note">{t('La cola real requiere una cuenta individual autorizada. Este recorrido es solo de prueba.', 'The real queue requires an individually authorized account. This is a preview only.')}</p>
      </form>

      {visibleTickets.length === 0 && <div className="panel request-empty">
        <h2>{t('No hay tickets de muestra en esta vista', 'No sample tickets in this view')}</h2>
        <p>{t('Pruebe otro filtro o reinicie la demostración.', 'Try another filter or reset the demo.')}</p>
      </div>}

      {visibleTickets.length > 0 && <div className="request-list staff-request-list" aria-live="polite">
        {visibleTickets.map((ticket) => {
          const current = draftFor(ticket);
          const type = requestText[ticket.request_type] || ['Solicitud', 'Request'];
          const payload = ticket.payload || {};
          const context = ticket.context_snapshot || {};
          const locked = ticket.status === 'completed';
          const hasChanges = current.status !== ticket.status || current.priority !== ticket.priority ||
            current.assigned_staff_id !== (ticket.assigned_staff_id || '');

          return (
            <article className="panel staff-request-card staff-demo-card" key={ticket.id}>
              <div className="request-card-top">
                <div>
                  <span className="mini-label">{t('REFERENCIA DE MUESTRA', 'SAMPLE REFERENCE')}</span>
                  <strong className="request-reference" dir="ltr">{'GL-' + ticket.id}</strong>
                </div>
                <div className="ticket-badges">
                  <span className={'request-status-badge status-' + ticket.status}>{label(t, Object.fromEntries(statuses.map(([key, es, en]) => [key, [es, en]])), ticket.status)}</span>
                  <span className={'ticket-priority priority-' + ticket.priority}>{label(t, Object.fromEntries(priorities.map(([key, es, en]) => [key, [es, en]])), ticket.priority)}</span>
                </div>
              </div>
              <h2>{t(type[0], type[1])}</h2>
              <div className="staff-customer-row">
                <strong>{ticket.customer_name}</strong>
                <span dir="ltr">{ticket.phone_e164} <small>{t('(ficticio)', '(fictional)')}</small></span>
              </div>
              <div className="staff-context-grid">
                <span>{t('Página', 'Page')}<strong>{label(t, routeText, ticket.source_route)}</strong></span>
                <span>{t('Recibido', 'Received')}<strong>{formatDate(ticket.created_at, lang)}</strong></span>
                {ticket.preferred_callback_window && <span>{t('Horario solicitado', 'Preferred call time')}<strong>{label(t, callbackWindowText, ticket.preferred_callback_window)}</strong></span>}
                {ticket.policy_number && <span>{t('Póliza', 'Policy')}<strong dir="ltr">{ticket.policy_number}</strong></span>}
                {ticket.carrier_slug && <span>{t('Aseguradora', 'Carrier')}<strong>{ticket.carrier_slug}</strong></span>}
                {ticket.loan_number && <span>{t('Préstamo', 'Loan')}<strong dir="ltr">{ticket.loan_number}</strong></span>}
                {context.loan_type && <span>{t('Tipo de préstamo', 'Loan type')}<strong>{context.loan_type}</strong></span>}
                {typeof context.renewal_eligible === 'boolean' && <span>{t('Renovación en sistema', 'Renewal on file')}<strong>{context.renewal_eligible ? t('Sí', 'Yes') : t('No', 'No')}</strong></span>}
              </div>
              {payload.change_type && <p><strong>{t('Cambio:', 'Change:')}</strong> {label(t, detailText, payload.change_type, ['Otro cambio', 'Other change'])}</p>}
              {payload.renewal_type && <p><strong>{t('Renovación:', 'Renewal:')}</strong> {label(t, detailText, payload.renewal_type, ['Otra opción', 'Other option'])}</p>}
              <div className="staff-request-note"><strong>{t('Motivo del cliente (muestra):', 'Sample customer reason:')}</strong><p>{ticket.customer_message}</p></div>
              <div className="request-time-row">
                <span>{t('Último cambio', 'Last updated')}<strong>{formatDate(ticket.updated_at || ticket.created_at, lang)}</strong></span>
                <span>{t('Asignación de muestra', 'Sample assignment')}<strong>{demoStaff.find((member) => member.id === ticket.assigned_staff_id)?.displayName || t('Sin asignar', 'Unassigned')}</strong></span>
              </div>

              <div className="staff-status-actions">
                <label htmlFor={'demo-status-' + ticket.id}>{t('Estado (demo)', 'Status (demo)')}</label>
                <select id={'demo-status-' + ticket.id} className="input" value={current.status}
                  onChange={(event) => editDraft(ticket, 'status', event.target.value)} disabled={locked}>
                  {statuses.map(([value, es, en]) => <option key={value} value={value}>{t(es, en)}</option>)}
                </select>
                <label htmlFor={'demo-priority-' + ticket.id}>{t('Prioridad (demo)', 'Priority (demo)')}</label>
                <select id={'demo-priority-' + ticket.id} className="input" value={current.priority}
                  onChange={(event) => editDraft(ticket, 'priority', event.target.value)}>
                  {priorities.map(([value, es, en]) => <option key={value} value={value}>{t(es, en)}</option>)}
                </select>
                <label htmlFor={'demo-assignee-' + ticket.id}>{t('Asignar a (demo)', 'Assign to (demo)')}</label>
                <select id={'demo-assignee-' + ticket.id} className="input" value={current.assigned_staff_id}
                  onChange={(event) => editDraft(ticket, 'assigned_staff_id', event.target.value)}>
                  <option value="">{t('Sin asignar', 'Unassigned')}</option>
                  {demoStaff.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}
                </select>
                <button type="button" className="button" disabled={!hasChanges} onClick={() => saveChanges(ticket)}>
                  {t('Aplicar cambios de muestra', 'Apply sample changes')}
                </button>
              </div>

              <section className="staff-notes" aria-label={t('Notas de demostración', 'Demo notes')}>
                <h3>{t('Notas internas (demo)', 'Internal notes (demo)')}</h3>
                {ticket.notes.map((note) => <div className="staff-note" key={note.id}>
                  <strong>{note.staffName} · {formatDate(note.created_at, lang)}</strong>
                  <p>{note.body}</p>
                </div>)}
                <label htmlFor={'demo-note-' + ticket.id}>{t('Agregar nota de muestra', 'Add a sample note')}</label>
                <textarea id={'demo-note-' + ticket.id} className="input" maxLength={2000}
                  value={noteDrafts[ticket.id] || ''}
                  onInput={(event) => setNoteDrafts((previous) => ({ ...previous, [ticket.id]: event.target.value }))} />
                <button type="button" className="button secondary" disabled={!(noteDrafts[ticket.id] || '').trim()}
                  onClick={() => addNote(ticket)}>
                  {t('Guardar nota solo en demo', 'Save note in demo only')}
                </button>
              </section>

              {ticket.events.length > 0 && <details className="staff-history">
                <summary>{t('Historial de actividad (demo)', 'Activity history (demo)')} ({ticket.events.length})</summary>
                <ul>{ticket.events.slice(0, 5).map((event) => <li key={event.id}>
                  <span>{event.staffName || t('Cliente de muestra', 'Sample customer')}</span>
                  <span>{eventText(t, event.event_type)}</span>
                  <time>{formatDate(event.created_at, lang)}</time>
                </li>)}</ul>
              </details>}
            </article>
          );
        })}
      </div>}
    </section>
  );
}
