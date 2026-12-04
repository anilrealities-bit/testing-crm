'use strict';

// Central notification persistence adapter. All database access stays server-side.
const crypto = require('crypto');
const pushDelivery = require('./push_delivery.js');

function getConfig() {
  const baseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) throw new Error('Central notification storage is not configured.');
  return { baseUrl, serviceKey };
}

async function dbRequest(table, method, query, payload) {
  const { baseUrl, serviceKey } = getConfig();
  const response = await fetch(baseUrl + '/rest/v1/' + table + (query || ''), {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation'
    },
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
  const raw = await response.text();
  if (!response.ok) throw new Error('Notification storage failed (' + response.status + '): ' + raw.slice(0, 240));
  return raw ? JSON.parse(raw) : [];
}

function safeId(value) {
  return String(value || '').trim().replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 160);
}

async function createForRecipients(event) {
  const eventKey = safeId(event.eventKey);
  const recipients = Array.isArray(event.recipients) ? event.recipients : [];
  if (!eventKey || !recipients.length) throw new Error('An event key and at least one recipient are required.');
  const rows = recipients.map(recipient => ({
    id: 'ntf_' + crypto.randomUUID(),
    event_key: eventKey,
    recipient_id: safeId(recipient.id),
    recipient_role: String(recipient.role || 'ASSOCIATE').toUpperCase(),
    title: String(event.title || 'CRM Notification').slice(0, 180),
    body: String(event.body || '').slice(0, 1200),
    category: String(event.category || 'GENERAL').slice(0, 60),
    severity: ['INFO','REMINDER','IMPORTANT','CRITICAL'].includes(event.severity) ? event.severity : 'INFO',
    status: event.scheduledAt ? 'SCHEDULED' : 'GENERATED',
    action_required: !!event.actionRequired,
    due_at: event.dueAt || null,
    next_escalation_at: event.scheduledAt || event.nextEscalationAt || null,
    metadata: event.metadata && typeof event.metadata === 'object' ? event.metadata : {}
  })).filter(row => row.recipient_id);
  if (!rows.length) throw new Error('No valid notification recipients were supplied.');
  return await dbRequest('bnr_notifications', 'POST', '?on_conflict=event_key,recipient_id', rows);
}

async function listForUser(userId, limit = 60) {
  const id = safeId(userId);
  if (!id) throw new Error('A valid recipient ID is required.');
  const boundedLimit = Math.max(1, Math.min(100, Number(limit) || 60));
  return await dbRequest(
    'bnr_notifications',
    'GET',
    '?select=*&recipient_id=eq.' + encodeURIComponent(id) + '&order=created_at.desc&limit=' + boundedLimit
  );
}

async function updateForUser(notificationId, userId, action) {
  const id = safeId(notificationId);
  const recipient = safeId(userId);
  if (!id || !recipient) throw new Error('Notification and recipient IDs are required.');
  const allowed = {
    READ: { status: 'READ' },
    ACKNOWLEDGED: { status: 'ACKNOWLEDGED' },
    ACTION_COMPLETED: { status: 'ACTION_COMPLETED', action_confirmed_at: new Date().toISOString(), next_escalation_at: null },
    CLOSED: { status: 'CLOSED', next_escalation_at: null }
  };
  const patch = allowed[String(action || '').toUpperCase()];
  if (!patch) throw new Error('Unsupported notification action.');
  patch.updated_at = new Date().toISOString();
  const current = await dbRequest('bnr_notifications', 'GET', '?select=id,event_key,metadata&id=eq.' + encodeURIComponent(id) + '&recipient_id=eq.' + encodeURIComponent(recipient) + '&limit=1');
  if (!current.length) return [];
  const updated = await dbRequest(
    'bnr_notifications',
    'PATCH',
    '?id=eq.' + encodeURIComponent(id) + '&recipient_id=eq.' + encodeURIComponent(recipient),
    patch
  );
  if (String(action).toUpperCase() === 'ACTION_COMPLETED') {
    const lifecycleId = safeId(current[0].metadata && current[0].metadata.lifecycleId);
    if (lifecycleId) await dbRequest('bnr_notifications', 'PATCH', '?event_key=like.' + encodeURIComponent(lifecycleId + '.*') + '&status=eq.SCHEDULED', { status: 'CLOSED', next_escalation_at: null, updated_at: new Date().toISOString() });
  }
  return updated;
}

async function savePushSubscription(employeeId, subscription, deviceLabel) {
  const id = safeId(employeeId);
  const endpoint = String(subscription && subscription.endpoint || '').trim();
  const p256dh = String(subscription && subscription.keys && subscription.keys.p256dh || '').trim();
  const auth = String(subscription && subscription.keys && subscription.keys.auth || '').trim();
  if (!id || !endpoint.startsWith('https://') || !p256dh || !auth) throw new Error('A valid authenticated push subscription is required.');
  const row = {
    id: 'push_' + crypto.createHash('sha256').update(id + '|' + endpoint).digest('hex').slice(0, 40),
    employee_id: id, endpoint, p256dh, auth,
    device_label: String(deviceLabel || 'CRM device').slice(0, 100),
    updated_at: new Date().toISOString()
  };
  return await dbRequest('bnr_push_subscriptions', 'POST', '?on_conflict=employee_id,endpoint', [row]);
}

async function listPushSubscriptions(employeeId) {
  const id = safeId(employeeId);
  if (!id) return [];
  return await dbRequest('bnr_push_subscriptions', 'GET', '?select=id,employee_id,endpoint,p256dh,auth,device_label&employee_id=eq.' + encodeURIComponent(id));
}

async function removePushSubscription(id) {
  const safe = safeId(id);
  if (!safe) return;
  await dbRequest('bnr_push_subscriptions', 'DELETE', '?id=eq.' + encodeURIComponent(safe));
}

async function sendPushToRecipient(employeeId, notification) {
  const subscriptions = await listPushSubscriptions(employeeId);
  let delivered = 0;
  for (const subscription of subscriptions) {
    try {
      const result = await pushDelivery.send(subscription, {
        title: notification.title,
        body: notification.body,
        severity: notification.severity,
        notificationId: notification.id,
        tag: notification.event_key,
        url: '/'
      });
      if (result.expired) await removePushSubscription(subscription.id);
      else delivered++;
    } catch (error) {
      console.warn('Push delivery failed for subscription:', error.message);
    }
  }
  return delivered;
}

async function getDueEscalations(now = new Date()) {
  return await dbRequest(
    'bnr_notifications',
    'GET',
    '?select=*&status=eq.SCHEDULED&next_escalation_at=lte.' +
      encodeURIComponent(now.toISOString()) + '&order=next_escalation_at.asc&limit=100'
  );
}

async function activateDue(now = new Date()) {
  const due = await getDueEscalations(now);
  const activated = [];
  for (const row of due) {
    const result = await dbRequest('bnr_notifications', 'PATCH',
      '?id=eq.' + encodeURIComponent(row.id) + '&status=eq.SCHEDULED&next_escalation_at=lte.' + encodeURIComponent(now.toISOString()),
      { status: 'GENERATED', next_escalation_at: null, updated_at: now.toISOString() });
    if (result.length) {\n      activated.push(result[0]);\n      await sendPushToRecipient(result[0].recipient_id, result[0]);\n    }
  }
  return activated;
}

module.exports = { createForRecipients, listForUser, updateForUser, getDueEscalations, activateDue, savePushSubscription, pushDelivery };
