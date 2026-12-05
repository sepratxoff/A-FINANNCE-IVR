import { normalizePhone } from './security.js';

const accountPattern = /^AC[0-9a-f]{32}$/i;

export function notificationConfiguration(env = process.env) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = env;
  if (!accountPattern.test(sid || '') || typeof token !== 'string' || !token ||
      !/^\+1\d{10}$/.test(from || '')) return null;
  return {
    sid,
    token,
    from,
    staffPhone: normalizePhone(env.GREENLITE_STAFF_NOTIFICATION_PHONE || ''),
  };
}

export function notificationsEnabled(env = process.env) {
  return env.GREENLITE_ENABLE_CUSTOMER_API === 'true' &&
    env.GREENLITE_ENABLE_SERVICE_REQUESTS === 'true' &&
    env.GREENLITE_ENABLE_STAFF_QUEUE === 'true' &&
    env.GREENLITE_ENABLE_NOTIFICATIONS === 'true' &&
    !!notificationConfiguration(env);
}

export function staffNotificationsEnabled(env = process.env) {
  return notificationsEnabled(env) &&
    !!normalizePhone(env.GREENLITE_STAFF_NOTIFICATION_PHONE || '');
}

function smsBody(job) {
  const ref = job.reference_code;
  if (typeof ref !== 'string' || !/^GL-[0-9A-F-]{36}$/.test(ref)) throw new Error('invalid_notification');
  const es = job.language === 'es';
  const stop = es ? ' Responda STOP para dejar de recibir avisos.' : ' Reply STOP to stop updates.';

  if (job.event_type === 'staff_new') {
    return es
      ? `Greenlite: Hay una nueva solicitud ${ref}. Revísela en la cola interna. No incluye datos del cliente.`
      : `Greenlite: New request ${ref}. Review it in the internal queue. No customer details are included.`;
  }
  if (job.event_type === 'customer_received') {
    return (es
      ? `Greenlite: Recibimos su solicitud ${ref}. Le avisaremos cuando haya novedades.`
      : `Greenlite: We received your request ${ref}. We’ll let you know when there is an update.`) + stop;
  }
  if (job.event_type === 'customer_status') {
    if (job.target_status === 'in_progress') {
      return (es
        ? `Greenlite: Un agente está revisando su solicitud ${ref}.`
        : `Greenlite: An agent is reviewing your request ${ref}.`) + stop;
    }
    if (job.target_status === 'new') {
      return (es
        ? `Greenlite: Su solicitud ${ref} volvió a la cola para revisión.`
        : `Greenlite: Your request ${ref} is back in the review queue.`) + stop;
    }
    if (job.target_status === 'completed') {
      return (es
        ? `Greenlite: Su solicitud ${ref} se completó. Llámenos si necesita ayuda.`
        : `Greenlite: Your request ${ref} is complete. Call us if you need help.`) + stop;
    }
  }
  throw new Error('invalid_notification');
}

export async function sendNotificationSms(job, {
  config = notificationConfiguration(),
  fetcher = fetch,
} = {}) {
  if (!config) throw new Error('provider_unavailable');
  const to = job.event_type === 'staff_new'
    ? config.staffPhone
    : normalizePhone(job.recipient_phone || '');
  if (!to) throw new Error('recipient_not_configured');

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.sid)}/Messages.json`;
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(config.sid + ':' + config.token).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ From: config.from, To: to, Body: smsBody(job) }),
    signal: typeof globalThis.AbortSignal?.timeout === 'function' ? globalThis.AbortSignal.timeout(8000) : undefined,
  });
  if (!response.ok) throw new Error('sms_delivery_failed');
}

export async function processNotificationQueue(db, { limit = 20, deliver = sendNotificationSms } = {}) {
  const { data, error } = await db.rpc('portal_claim_service_request_notifications', { p_limit: limit });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('notification_queue_unavailable');

  let delivered = 0;
  let failed = 0;
  for (const job of data) {
    let sent = false;
    let safeError = 'sms_delivery_failed';
    try {
      await deliver(job);
      sent = true;
    } catch (error) {
      const code = error?.message;
      safeError = ['recipient_not_configured', 'provider_unavailable', 'invalid_notification'].includes(code)
        ? code
        : 'sms_delivery_failed';
    }

    const result = await db.rpc('portal_finish_service_request_notification', {
      p_notification: job.notification_id,
      p_sent: sent,
      p_error: sent ? null : safeError,
    });
    if (result.error || result.data !== true) throw result.error || new Error('notification_ack_failed');
    if (sent) delivered += 1;
    else failed += 1;
  }
  return { claimed: data.length, delivered, failed };
}
