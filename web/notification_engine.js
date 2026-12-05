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

async function dbRequest(table, method, query, payload, prefer = 'return=representation') {
  const { baseUrl, serviceKey } = getConfig();
  const response = await fetch(baseUrl + '/rest/v1/' + table + (query || ''), {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: prefer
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
  // Every event gets a stable lifecycle key. Explicit lifecycle IDs group
  // multi-step workflows (such as site visits); event keys cover general events.
  const suppliedMetadata = event.metadata && typeof event.metadata === 'object' ? event.metadata : {};
  const lifecycleId = safeId(suppliedMetadata.lifecycleId || eventKey);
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
    metadata: { ...suppliedMetadata, lifecycleId }
  })).filter(row => row.recipient_id);
  if (!rows.length) throw new Error('No valid notification recipients were supplied.');
  const created = await dbRequest('bnr_notifications', 'POST', '?on_conflict=event_key,recipient_id', rows);
  // Deliver immediately to every registered device for active notifications.
  // Push failures must never roll back or block the central in-app notification.
  if (!event.scheduledAt && Array.isArray(created)) {
    await Promise.all(created.map(async notification => {
      try { await sendPushToRecipient(notification.recipient_id, notification); }
      catch (pushError) { console.warn('Immediate push delivery unavailable:', pushError.message); }
    }));
  }
  return created;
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
    const lifecycleId = safeId(
      (current[0].metadata && current[0].metadata.lifecycleId) || current[0].event_key
    );
    if (lifecycleId) {
      // Completing the underlying action closes every reminder/escalation in
      // this lifecycle, including already delivered or read management copies.
      await dbRequest('bnr_notifications', 'PATCH',
        '?metadata->>lifecycleId=eq.' + encodeURIComponent(lifecycleId) +
        '&id=neq.' + encodeURIComponent(id) +
        '&status=not.in.(ACTION_COMPLETED,CLOSED)',
        { status: 'CLOSED', next_escalation_at: null, updated_at: new Date().toISOString() });
    }
  }
  return updated;
}

async function createLeadActionRecord(action) {
  const id = safeId(action && action.id);
  if (!id) throw new Error('A valid lead action ID is required.');
  const existing = await dbRequest('bnr_lead_actions', 'GET',
    '?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1');
  if (existing.length) return existing[0];
  const rows = await dbRequest('bnr_lead_actions', 'POST', '', {
    ...action, id, status: 'PENDING', created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });
  return rows[0] || null;
}

async function completeLeadActionLifecycle(leadActionId, completedAt = new Date()) {
  const actionId = safeId(leadActionId);
  if (!actionId) throw new Error('A valid lead action ID is required.');
  const rows = await dbRequest('bnr_notifications', 'GET',
    '?select=id&metadata->>leadActionId=eq.' + encodeURIComponent(actionId) +
    '&status=not.in.(ACTION_COMPLETED,CLOSED)&limit=100');
  if (!rows.length) return [];
  return await dbRequest('bnr_notifications', 'PATCH',
    '?metadata->>leadActionId=eq.' + encodeURIComponent(actionId) +
    '&status=not.in.(ACTION_COMPLETED,CLOSED)',
    { status: 'ACTION_COMPLETED', action_confirmed_at: completedAt.toISOString(),
      next_escalation_at: null, updated_at: completedAt.toISOString() });
}

async function savePushSubscription(employeeId, subscription, deviceLabel) {
  const id = safeId(employeeId);
  const endpoint = String(subscription && subscription.endpoint || '').trim();
  const p256dh = String(subscription && subscription.keys && subscription.keys.p256dh || '').trim();
  const auth = String(subscription && subscription.keys && subscription.keys.auth || '').trim();
  if (!id || !endpoint.startsWith('https://') || !p256dh || !auth) throw new Error('A valid authenticated push subscription is required.');
  // A browser push endpoint identifies one physical browser/app installation.
  // It must have exactly one employee owner, even when employees share a device.
  // Transfer ownership to the currently authenticated employee before upserting.
  await dbRequest(
    'bnr_push_subscriptions',
    'DELETE',
    '?endpoint=eq.' + encodeURIComponent(endpoint) + '&employee_id=neq.' + encodeURIComponent(id)
  );
  const row = {
    id: 'push_' + crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 40),
    employee_id: id, endpoint, p256dh, auth,
    device_label: String(deviceLabel || 'CRM device').slice(0, 100),
    updated_at: new Date().toISOString()
  };
  return await dbRequest('bnr_push_subscriptions', 'POST', '?on_conflict=endpoint', [row], 'resolution=merge-duplicates,return=representation');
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

async function removePushSubscriptionForEmployee(employeeId, endpoint) {
  const id = safeId(employeeId);
  const target = String(endpoint || '').trim();
  if (!id || !target.startsWith('https://')) throw new Error('A valid authenticated device endpoint is required.');
  return await dbRequest('bnr_push_subscriptions', 'DELETE', '?employee_id=eq.' + encodeURIComponent(id) + '&endpoint=eq.' + encodeURIComponent(target));
}

async function sendPushToRecipient(employeeId, notification) {
  const subscriptions = await listPushSubscriptions(employeeId);
  const results = await Promise.all(subscriptions.map(async subscription => {
    const payload = {
      title: notification.title,
      body: notification.body,
      severity: notification.severity,
      notificationId: notification.id,
      tag: notification.event_key,
      url: '/'
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = await pushDelivery.send(subscription, payload);
        if (result.expired) await removePushSubscription(subscription.id);
        return !result.expired;
      } catch (error) {
        const canRetry = error && error.retryable === true && attempt < 2;
        if (canRetry) {
          await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 300 : 900));
          continue;
        }
        console.warn('Push delivery failed for subscription:', error.message);
        return false;
      }
    }
    return false;
  }));
  return results.filter(Boolean).length;
}

async function getDueEscalations(now = new Date()) {
  const dueAt = encodeURIComponent(now.toISOString());
  return await dbRequest(
    'bnr_notifications',
    'GET',
    '?select=*&status=eq.SCHEDULED&next_escalation_at=lte.' + dueAt +
      '&order=next_escalation_at.asc&limit=100'
  );
}

async function getPendingActionEscalations(now = new Date()) {
  const dueAt = encodeURIComponent(now.toISOString());
  return await dbRequest(
    'bnr_notifications',
    'GET',
    '?select=*&action_required=eq.true&action_confirmed_at=is.null' +
      '&status=in.(GENERATED,DELIVERED,READ,ACKNOWLEDGED,ESCALATED)' +
      '&next_escalation_at=lte.' + dueAt +
      '&order=next_escalation_at.asc&limit=100'
  );
}

function escalationDelayMinutes(level) {
  return level <= 1 ? 30 : 15;
}

function escalationSeverity(level, current) {
  if (level >= 3 || current === 'CRITICAL') return 'CRITICAL';
  if (level >= 2 || current === 'IMPORTANT') return 'IMPORTANT';
  return 'REMINDER';
}

async function activateDue(now = new Date(), managementRecipients = []) {
  const due = await getDueEscalations(now);
  const activated = [];
  for (const row of due) {
    const nextAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
    const result = await dbRequest('bnr_notifications', 'PATCH',
      '?id=eq.' + encodeURIComponent(row.id) + '&status=eq.SCHEDULED&next_escalation_at=lte.' + encodeURIComponent(now.toISOString()),
      {
        status: 'GENERATED',
        next_escalation_at: row.action_required ? nextAt : null,
        updated_at: now.toISOString()
      });
    if (result.length) {
      activated.push(result[0]);
      await sendPushToRecipient(result[0].recipient_id, result[0]);
    }
  }

  // READ and ACKNOWLEDGED are deliberately still eligible. Only ACTION_COMPLETED
  // closes the lifecycle and removes the next escalation deadline.
  const pending = await getPendingActionEscalations(now);
  for (const row of pending) {
    const nextLevel = (Number(row.escalation_level) || 0) + 1;
    const nextAt = new Date(now.getTime() + escalationDelayMinutes(nextLevel) * 60 * 1000).toISOString();
    const severity = escalationSeverity(nextLevel, row.severity);
    const result = await dbRequest('bnr_notifications', 'PATCH',
      '?id=eq.' + encodeURIComponent(row.id) +
      '&action_confirmed_at=is.null&next_escalation_at=lte.' + encodeURIComponent(now.toISOString()) +
      '&status=in.(GENERATED,DELIVERED,READ,ACKNOWLEDGED,ESCALATED)',
      {
        status: 'ESCALATED',
        severity,
        escalation_level: nextLevel,
        next_escalation_at: nextAt,
        updated_at: now.toISOString()
      });
    if (!result.length) continue;
    const escalated = result[0];
    activated.push(escalated);
    await sendPushToRecipient(escalated.recipient_id, escalated);

    const lifecycleId = safeId(
      (escalated.metadata && escalated.metadata.lifecycleId) || escalated.event_key
    );
    const management = (Array.isArray(managementRecipients) ? managementRecipients : [])
      .filter(x => x && safeId(x.id) && safeId(x.id) !== escalated.recipient_id);
    if (management.length && lifecycleId) {
      const managementRows = await createForRecipients({
        eventKey: escalated.event_key + '.escalation.' + nextLevel,
        recipients: management,
        title: 'Escalation: ' + escalated.title,
        body: 'Action is still pending after reminder. Please follow up with the assigned associate.',
        category: escalated.category,
        severity,
        actionRequired: false,
        metadata: {
          ...(escalated.metadata || {}),
          lifecycleId,
          escalationLevel: nextLevel,
          escalatedRecipientId: escalated.recipient_id,
          escalatedNotificationId: escalated.id
        }
      });
      for (const managementRow of managementRows) {
        await sendPushToRecipient(managementRow.recipient_id, managementRow);
      }
    }
  }
  return activated;
}

module.exports = { createForRecipients, listForUser, updateForUser, createLeadActionRecord, completeLeadActionLifecycle, getDueEscalations, activateDue, savePushSubscription, removePushSubscriptionForEmployee, pushDelivery };
