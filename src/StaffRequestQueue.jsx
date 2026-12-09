import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, LogOut, PhoneCall, RefreshCw, Search } from 'lucide-react';
import { safePhone } from './live-utils.js';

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

function dateText(value, lang) {
  if (typeof value !== 'string') return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

function selectText(t, table, key, fallback = ['—', '—']) {
  const values = table[key] || fallback;
  return t(values[0], values[1]);
}

export default function StaffRequestQueue({ t, lang, onDemo }) {
  const [authState, setAuthState] = useState('checking');
  const [staff, setStaff] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [filter, setFilter] = useState('new');
  const [typeFilter, setTypeFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [tickets, setTickets] = useState([]);
  const [staffMembers, setStaffMembers] = useState([]);
  const [notes, setNotes] = useState([]);
  const [events, setEvents] = useState([]);
  const [selected, setSelected] = useState({});
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [busyTicket, setBusyTicket] = useState('');
  const [busyNote, setBusyNote] = useState('');

  async function loadQueue() {
    setState('loading');
    setError('');
    const params = new URLSearchParams({ status: filter, type: typeFilter, assigned: assignmentFilter });
    try {
      const response = await fetch('/api/staff/requests?' + params.toString(), {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await response.json();
      if (response.status === 401) {
        setStaff(null);
        setAuthState('login');
        setTickets([]);
        setState('idle');
        return;
      }
      if (!response.ok || data.ok !== true || !Array.isArray(data.tickets)) throw new Error('unavailable');
      setStaff(data.currentStaff);
      setStaffMembers(Array.isArray(data.staffMembers) ? data.staffMembers : []);
      setTickets(data.tickets);
      setNotes(Array.isArray(data.notes) ? data.notes : []);
      setEvents(Array.isArray(data.events) ? data.events : []);
      setSelected(Object.fromEntries(data.tickets.map((ticket) => [ticket.id, {
        status: ticket.status,
        priority: ticket.priority,
        assigned_staff_id: ticket.assigned_staff_id || '',
      }])));
      setState('loaded');
    } catch {
      setError('unavailable');
      setState('error');
    }
  }

  useEffect(() => {
    let active = true;
    fetch('/api/staff/auth/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(response.status === 503 ? 'unavailable' : 'session');
        if (!active) return;
        if (data.authenticated === true && data.staff) {
          setStaff(data.staff);
          setAuthState('authenticated');
          await loadQueue();
        } else {
          setAuthState('login');
        }
      })
      .catch((cause) => {
        if (active) {
          setAuthState(cause.message === 'unavailable' ? 'unavailable' : 'login');
          if (cause.message !== 'unavailable') setAuthError('login');
        }
      });
    return () => { active = false; };
  }, []);

  async function login(event) {
    event.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const response = await fetch('/api/staff/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (response.status === 401) throw new Error('login');
      if (!response.ok || data.ok !== true || !data.staff) throw new Error('unavailable');
      setStaff(data.staff);
      setPassword('');
      setAuthState('authenticated');
      await loadQueue();
    } catch (cause) {
      setAuthError(cause.message === 'unavailable' ? 'unavailable' : 'login');
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    try {
      await fetch('/api/staff/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      setStaff(null);
      setTickets([]);
      setNotes([]);
      setEvents([]);
      setPassword('');
      setAuthState('login');
      setState('idle');
    }
  }

  async function updateTicket(ticket) {
    const values = selected[ticket.id] || {};
    if (busyTicket) return;
    setBusyTicket(ticket.id);
    setError('');
    try {
      const response = await fetch('/api/staff/requests', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ticket.id, ...values }),
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error('update');
      await loadQueue();
    } catch {
      setError('update');
    } finally {
      setBusyTicket('');
    }
  }

  async function addNote(ticket) {
    const note = noteDrafts[ticket.id] || '';
    if (!note.trim() || busyNote) return;
    setBusyNote(ticket.id);
    setError('');
    try {
      const response = await fetch('/api/staff/requests', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ticket.id, note }),
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error('note');
      setNoteDrafts((previous) => ({ ...previous, [ticket.id]: '' }));
      await loadQueue();
    } catch {
      setError('note');
    } finally {
      setBusyNote('');
    }
  }

  const visibleTickets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return tickets;
    return tickets.filter((ticket) => [
      ticket.customer_name,
      ticket.phone_e164,
      ticket.policy_number,
      ticket.loan_number,
      ticket.id,
      ticket.customer_message,
      ticket.source_route,
    ].some((value) => String(value || '').toLocaleLowerCase().includes(query)));
  }, [tickets, search]);

  if (authState === 'checking') {
    return <div className="panel" role="status">{t('Verificando acceso del equipo...', 'Checking staff access...')}</div>;
  }

  if (authState === 'unavailable') {
    return (
      <section className="staff-queue" aria-labelledby="staff-queue-title">
        <h1 id="staff-queue-title">{t('Atención del equipo', 'Staff support desk')}</h1>
        <div className="panel" role="status">
          <h2>{t('El acceso del equipo no está habilitado', 'Staff access is not enabled')}</h2>
          <p>{t('Comuníquese con el administrador de Greenlite.', 'Contact the Greenlite administrator.')}</p>
          {onDemo && <button type="button" className="button secondary staff-demo-entry" onClick={onDemo}>
            {t('Ver demostración con datos ficticios', 'View demo with fictional data')}
          </button>}
        </div>
      </section>
    );
  }

  if (authState !== 'authenticated' || !staff) {
    return (
      <section className="staff-auth" aria-labelledby="staff-auth-title">
        <div className="request-inbox-heading">
          <div>
            <div className="eyebrow">{t('ACCESO PRIVADO', 'PRIVATE STAFF ACCESS')}</div>
            <h1 id="staff-auth-title">{t('Atención del equipo', 'Staff support desk')}</h1>
            <p>{t('Solo las cuentas invitadas por Greenlite pueden entrar.', 'Only staff accounts invited by Greenlite can sign in.')}</p>
          </div>
          <ClipboardList size={26} aria-hidden="true" />
        </div>
        <form className="panel staff-login-form" onSubmit={login}>
          <label htmlFor="staff-email">{t('Correo del equipo', 'Staff email')}</label>
          <input
            className="input"
            id="staff-email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
            value={email}
            onInput={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="staff-password">{t('Contraseña', 'Password')}</label>
          <input
            className="input"
            id="staff-password"
            type="password"
            autoComplete="current-password"
            maxLength={256}
            required
            value={password}
            onInput={(event) => setPassword(event.target.value)}
          />
          {authError && <div className="form-error" role="alert">
            {authError === 'unavailable'
              ? t('El acceso no está disponible ahora. Inténtelo más tarde.', 'Staff access is unavailable right now. Try again later.')
              : t('No se pudo iniciar sesión. Verifique sus datos o comuníquese con el administrador.', 'Sign-in failed. Check your details or contact the administrator.')}
          </div>}
          <button className="button" disabled={authBusy}>
            {authBusy ? t('Verificando...', 'Signing in...') : t('Entrar al equipo', 'Sign in to staff')}
          </button>
          <p className="staff-privacy-note">{t('Si necesita acceso, pida una invitación al administrador. No hay registro público.', 'Ask the administrator for an invitation if you need access. Public sign-up is disabled.')}</p>
          {onDemo && <button type="button" className="button secondary staff-demo-entry" onClick={onDemo}>
            {t('Ver demostración con datos ficticios', 'View demo with fictional data')}
          </button>}
        </form>
      </section>
    );
  }

  return (
    <section className="staff-queue" aria-labelledby="staff-queue-title">
      <div className="request-inbox-heading staff-dashboard-heading">
        <div>
          <div className="eyebrow">{t('ACCESO PRIVADO · ' + staff.role.toUpperCase(), 'PRIVATE ACCESS · ' + staff.role.toUpperCase())}</div>
          <h1 id="staff-queue-title">{t('Atención del equipo', 'Staff support desk')}</h1>
          <p>{t('Bienvenido/a, ' + staff.displayName + '. Organice solicitudes y llamadas de clientes.', 'Welcome, ' + staff.displayName + '. Organize customer requests and callbacks.')}</p>
        </div>
        <button type="button" className="text-button staff-logout" onClick={logout}>
          <LogOut size={17} aria-hidden="true" />{t('Cerrar sesión', 'Sign out')}
        </button>
      </div>

      <form className="panel staff-queue-controls" onSubmit={(event) => { event.preventDefault(); loadQueue(); }}>
        <label htmlFor="staff-status-filter">{t('Estado', 'Status')}</label>
        <select className="input" id="staff-status-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="new">{t('Nuevas', 'New')}</option>
          <option value="in_progress">{t('En revisión', 'In progress')}</option>
          <option value="completed">{t('Completadas', 'Completed')}</option>
          <option value="all">{t('Todas', 'All')}</option>
        </select>
        <label htmlFor="staff-type-filter">{t('Tipo', 'Ticket type')}</label>
        <select className="input" id="staff-type-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
          <option value="all">{t('Todos los tipos', 'All types')}</option>
          <option value="callback">{t('Solicitudes de llamada', 'Callback requests')}</option>
          <option value="service_request">{t('Solicitudes de servicio', 'Service requests')}</option>
        </select>
        <label htmlFor="staff-assignment-filter">{t('Asignación', 'Assignment')}</label>
        <select className="input" id="staff-assignment-filter" value={assignmentFilter} onChange={(event) => setAssignmentFilter(event.target.value)}>
          <option value="all">{t('Todas las asignaciones', 'All assignments')}</option>
          <option value="mine">{t('Asignadas a mí', 'Assigned to me')}</option>
        </select>
        <label htmlFor="staff-ticket-search">{t('Buscar', 'Search')}</label>
        <div className="staff-search-row">
          <Search size={17} aria-hidden="true" />
          <input
            className="input"
            id="staff-ticket-search"
            type="search"
            value={search}
            onInput={(event) => setSearch(event.target.value)}
            placeholder={t('Nombre, teléfono o referencia', 'Name, phone, or reference')}
          />
        </div>
        <button className="button" disabled={state === 'loading'}>
          <RefreshCw size={17} aria-hidden="true" className={state === 'loading' ? 'is-spinning' : ''} />
          {state === 'loading' ? t('Cargando...', 'Loading...') : t('Actualizar cola', 'Refresh queue')}
        </button>
        <p className="staff-privacy-note">{t('Los datos y notas de esta cola son privados para personal autorizado.', 'Ticket details and internal notes are private to authorized staff.')}</p>
      </form>

      {error && <div className="form-error" role="alert">
        {error === 'update'
          ? t('No se pudo actualizar el ticket. Revise el estado e inténtelo de nuevo.', 'Ticket update failed. Refresh and try again.')
          : error === 'note'
            ? t('No se pudo guardar la nota privada.', 'The private note could not be saved.')
            : t('No se pudo cargar la cola. Revise su conexión e inténtelo de nuevo.', 'Could not load the queue. Check your connection and try again.')}
      </div>}
      {state === 'loaded' && visibleTickets.length === 0 && (
        <div className="panel request-empty">
          <h2>{t('No hay tickets en esta vista', 'No tickets in this view')}</h2>
          <p>{t('Pruebe otro filtro o actualice la cola.', 'Try another filter or refresh the queue.')}</p>
        </div>
      )}
      {state === 'loaded' && visibleTickets.length > 0 && (
        <div className="request-list staff-request-list" aria-live="polite">
          {visibleTickets.map((ticket) => {
            const type = requestText[ticket.request_type] || ['Solicitud', 'Request'];
            const current = selected[ticket.id] || {
              status: ticket.status, priority: ticket.priority, assigned_staff_id: ticket.assigned_staff_id || '',
            };
            const phone = safePhone(ticket.phone_e164);
            const payload = ticket.payload && typeof ticket.payload === 'object' ? ticket.payload : {};
            const context = ticket.context_snapshot && typeof ticket.context_snapshot === 'object' ? ticket.context_snapshot : {};
            const ticketNotes = notes.filter((note) => note.ticket_id === ticket.id);
            const ticketEvents = events.filter((event) => event.ticket_id === ticket.id).slice(0, 5);
            const locked = ticket.status === 'completed';
            return (
              <article className="panel staff-request-card" key={ticket.id}>
                <div className="request-card-top">
                  <div>
                    <span className="mini-label">{t('REFERENCIA', 'REFERENCE')}</span>
                    <strong className="request-reference" dir="ltr">{'GL-' + String(ticket.id).toUpperCase()}</strong>
                  </div>
                  <div className="ticket-badges">
                    <span className={'request-status-badge status-' + ticket.status}>{selectText(t, Object.fromEntries(statuses.map(([key, es, en]) => [key, [es, en]])), ticket.status)}</span>
                    <span className={'ticket-priority priority-' + ticket.priority}>{selectText(t, Object.fromEntries(priorities.map(([key, es, en]) => [key, [es, en]])), ticket.priority)}</span>
                  </div>
                </div>
                <h2>{t(type[0], type[1])}</h2>
                <div className="staff-customer-row">
                  <strong>{ticket.customer_name || t('Cliente', 'Customer')}</strong>
                  {phone && <a href={'tel:' + phone}>{phone}</a>}
                </div>
                <div className="staff-context-grid">
                  <span>{t('Página', 'Page')}<strong>{selectText(t, routeText, ticket.source_route)}</strong></span>
                  <span>{t('Recibido', 'Received')}<strong>{dateText(ticket.created_at, lang)}</strong></span>
                  {ticket.preferred_callback_window && <span>{t('Horario solicitado', 'Preferred call time')}<strong>{selectText(t, callbackWindowText, ticket.preferred_callback_window)}</strong></span>}
                  {ticket.policy_number && <span>{t('Póliza', 'Policy')}<strong dir="ltr">{ticket.policy_number}</strong></span>}
                  {ticket.carrier_slug && <span>{t('Aseguradora', 'Carrier')}<strong>{ticket.carrier_slug}</strong></span>}
                  {ticket.loan_number && <span>{t('Préstamo', 'Loan')}<strong dir="ltr">{ticket.loan_number}</strong></span>}
                  {context.loan_type && <span>{t('Tipo de préstamo', 'Loan type')}<strong>{context.loan_type}</strong></span>}
                  {typeof context.renewal_eligible === 'boolean' && <span>{t('Renovación en sistema', 'Renewal on file')}<strong>{context.renewal_eligible ? t('Sí', 'Yes') : t('No', 'No')}</strong></span>}
                </div>
                {payload.change_type && <p><strong>{t('Cambio:', 'Change:')}</strong> {selectText(t, detailText, payload.change_type, ['Otro cambio', 'Other change'])}</p>}
                {payload.renewal_type && <p><strong>{t('Renovación:', 'Renewal:')}</strong> {selectText(t, detailText, payload.renewal_type, ['Otra opción', 'Other option'])}</p>}
                {typeof (ticket.customer_message || payload.note) === 'string' && (ticket.customer_message || payload.note) && (
                  <div className="staff-request-note"><strong>{t('Motivo del cliente:', 'Customer’s reason:')}</strong><p>{ticket.customer_message || payload.note}</p></div>
                )}
                <div className="request-time-row">
                  <span>{t('Último cambio', 'Last updated')}<strong>{dateText(ticket.updated_at || ticket.created_at, lang)}</strong></span>
                  <span>{t('Prioridad', 'Priority')}<strong>{selectText(t, Object.fromEntries(priorities.map(([key, es, en]) => [key, [es, en]])), ticket.priority)}</strong></span>
                </div>

                <div className="staff-status-actions">
                  <label htmlFor={'status-' + ticket.id}>{t('Estado', 'Status')}</label>
                  <select id={'status-' + ticket.id} className="input" value={current.status}
                    onChange={(event) => setSelected((previous) => ({ ...previous, [ticket.id]: { ...current, status: event.target.value } }))} disabled={locked || busyTicket === ticket.id}>
                    {statuses.map(([value, es, en]) => <option key={value} value={value}>{t(es, en)}</option>)}
                  </select>
                  <label htmlFor={'priority-' + ticket.id}>{t('Prioridad', 'Priority')}</label>
                  <select id={'priority-' + ticket.id} className="input" value={current.priority}
                    onChange={(event) => setSelected((previous) => ({ ...previous, [ticket.id]: { ...current, priority: event.target.value } }))} disabled={busyTicket === ticket.id}>
                    {priorities.map(([value, es, en]) => <option key={value} value={value}>{t(es, en)}</option>)}
                  </select>
                  <label htmlFor={'assignee-' + ticket.id}>{t('Asignar a', 'Assign to')}</label>
                  <select id={'assignee-' + ticket.id} className="input" value={current.assigned_staff_id}
                    onChange={(event) => setSelected((previous) => ({ ...previous, [ticket.id]: { ...current, assigned_staff_id: event.target.value } }))} disabled={busyTicket === ticket.id}>
                    <option value="">{t('Sin asignar', 'Unassigned')}</option>
                    {staffMembers.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}
                  </select>
                  <button type="button" className="button" disabled={busyTicket === ticket.id ||
                    (current.status === ticket.status && current.priority === ticket.priority && current.assigned_staff_id === (ticket.assigned_staff_id || ''))}
                    onClick={() => updateTicket(ticket)}>
                    {busyTicket === ticket.id ? t('Guardando...', 'Saving...') : t('Guardar cambios', 'Save changes')}
                  </button>
                </div>

                <section className="staff-notes" aria-label={t('Notas privadas', 'Private notes')}>
                  <h3>{t('Notas internas', 'Internal notes')}</h3>
                  {ticketNotes.map((note) => (
                    <div className="staff-note" key={note.id}>
                      <strong>{note.staffName} · {dateText(note.created_at, lang)}</strong>
                      <p>{note.body}</p>
                    </div>
                  ))}
                  <label htmlFor={'note-' + ticket.id}>{t('Agregar nota privada', 'Add private note')}</label>
                  <textarea id={'note-' + ticket.id} className="input" maxLength={2000}
                    value={noteDrafts[ticket.id] || ''}
                    onInput={(event) => setNoteDrafts((previous) => ({ ...previous, [ticket.id]: event.target.value }))} />
                  <button type="button" className="button secondary" disabled={busyNote === ticket.id || !(noteDrafts[ticket.id] || '').trim()}
                    onClick={() => addNote(ticket)}>
                    {busyNote === ticket.id ? t('Guardando...', 'Saving...') : t('Guardar nota privada', 'Save private note')}
                  </button>
                </section>

                {ticketEvents.length > 0 && <details className="staff-history">
                  <summary>{t('Historial de actividad', 'Activity history')} ({ticketEvents.length})</summary>
                  <ul>{ticketEvents.map((event) => <li key={event.id}>
                    <span>{event.staffName || t('Cliente', 'Customer')}</span>
                    <span>{event.event_type === 'created' ? t('creó el ticket', 'created the ticket') : event.event_type === 'note_added' ? t('agregó una nota', 'added a note') : t('actualizó el ticket', 'updated the ticket')}</span>
                    <time>{dateText(event.created_at, lang)}</time>
                  </li>)}</ul>
                </details>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
