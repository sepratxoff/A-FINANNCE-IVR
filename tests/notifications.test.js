import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationConfiguration, notificationsEnabled, sendNotificationSms, processNotificationQueue } from '../server/notifications.js';
import { createHandler as processNotifications } from '../api/cron/process-notifications.js';

const cronSecret = 'cron-test-secret-longer-than-32-characters';
const config = { sid: 'AC' + 'b'.repeat(32), token: 'private-token', from: '+19035551234', staffPhone: '+19035551235' };
const response = () => ({
  headers: {},
  setHeader(key, value) { this.headers[key] = value; },
  status(n) { this.statusCode = n; return this; },
  json(data) { this.data = data; return this; },
});

const env = {
  GREENLITE_ENABLE_CUSTOMER_API: 'true',
  GREENLITE_ENABLE_SERVICE_REQUESTS: 'true',
  GREENLITE_ENABLE_STAFF_QUEUE: 'true',
  GREENLITE_ENABLE_NOTIFICATIONS: 'true',
  TWILIO_ACCOUNT_SID: config.sid,
  TWILIO_AUTH_TOKEN: config.token,
  TWILIO_FROM_NUMBER: config.from,
  GREENLITE_STAFF_NOTIFICATION_PHONE: config.staffPhone,
};

test('notifications remain disabled until server flags and provider config are present', () => {
  assert.equal(notificationsEnabled({ ...env, GREENLITE_ENABLE_NOTIFICATIONS: 'false' }), false);
  assert.equal(notificationsEnabled({ ...env, TWILIO_AUTH_TOKEN: '' }), false);
  assert.equal(notificationsEnabled(env), true);
  assert.equal(notificationConfiguration(env).staffPhone, config.staffPhone);
});

test('customer SMS contains only a reference and status, in the selected language', async () => {
  const job = {
    event_type: 'customer_status', target_status: 'in_progress', language: 'es',
    reference_code: 'GL-12345678-AAAA-BBBB-CCCC-123456789ABC', recipient_phone: '+19035551234',
  };
  let call;
  await sendNotificationSms(job, { config, fetcher: async (...args) => { call = args; return { ok: true }; } });
  assert.equal(new URL(call[0]).hostname, 'api.twilio.com');
  assert.equal(call[1].body.get('To'), '+19035551234');
  assert.match(call[1].body.get('Body'), /Un agente está revisando/);
  assert.match(call[1].body.get('Body'), /STOP/);
  assert.doesNotMatch(call[1].body.get('Body'), /policy|póliza|Balance|account number/i);
  assert.ok(!call[0].includes(config.token));
});

test('staff SMS requires a server-configured number and never contains customer details', async () => {
  let body;
  const job = { event_type: 'staff_new', language: 'en', reference_code: 'GL-12345678-AAAA-BBBB-CCCC-123456789ABC' };
  await sendNotificationSms(job, { config, fetcher: async (_url, options) => { body = options.body.get('Body'); return { ok: true }; } });
  assert.match(body, /New request GL-/);
  assert.doesNotMatch(body, /Ana|903555|TEST-001|policy number/i);
  await assert.rejects(sendNotificationSms(job, { config: { ...config, staffPhone: null }, fetcher: async () => ({ ok: true }) }), /recipient_not_configured/);
});

test('notification worker leases jobs and records successful or retryable delivery without provider details', async () => {
  const job = {
    notification_id: 7,
    event_type: 'customer_received',
    recipient_phone: '+19035551234',
    language: 'en',
    reference_code: 'GL-12345678-AAAA-BBBB-CCCC-123456789ABC',
    target_status: 'new',
  };
  const calls = [];
  const db = { async rpc(name, args) {
    calls.push({ name, args });
    return name === 'portal_claim_service_request_notifications'
      ? { data: [job], error: null }
      : { data: true, error: null };
  } };
  const success = await processNotificationQueue(db, { deliver: async () => {} });
  assert.deepEqual(success, { claimed: 1, delivered: 1, failed: 0 });
  assert.equal(calls[0].name, 'portal_claim_service_request_notifications');
  assert.deepEqual(calls[1].args, { p_notification: 7, p_sent: true, p_error: null });

  calls.length = 0;
  const failure = await processNotificationQueue(db, { deliver: async () => { throw Error('provider secret and phone leaked'); } });
  assert.deepEqual(failure, { claimed: 1, delivered: 0, failed: 1 });
  assert.equal(calls[1].args.p_error, 'sms_delivery_failed');
  assert.doesNotMatch(calls[1].args.p_error, /secret|phone/);
});

test('notification cron endpoint requires a strong bearer secret and stays behind flags', async () => {
  const handler = processNotifications({
    isEnabled: () => true,
    getSecret: () => cronSecret,
    getDb: () => ({ rpc: async () => ({ data: [], error: null }) }),
  });
  let res = response();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 401);
  res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer ' + cronSecret } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.data, { ok: true, claimed: 0, delivered: 0, failed: 0 });

  res = response();
  await processNotifications({ isEnabled: () => false })({ method: 'GET', headers: { authorization: 'Bearer ' + cronSecret } }, res);
  assert.equal(res.statusCode, 503);
});
