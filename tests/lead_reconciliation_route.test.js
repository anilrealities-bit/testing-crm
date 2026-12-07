'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { handleLeadReconciliationPreview, DEFAULT_MAX_BYTES } = require('../web/lead_reconciliation_route');
const { buildSafeLeadReconciliationReport } = require('../web/lead_reconciliation_report');

function harness({ session = { role: 'ADMIN' }, authError = null, maxBytes, centralSnapshot } = {}) {
  const req = new EventEmitter();
  const res = {
    writableEnded: false,
    status: null,
    headers: null,
    body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = body || ''; this.writableEnded = true; }
  };
  let authCalls = 0;
  let buildCalls = 0;
  const dependencies = {
    requireAdminSession: async () => {
      authCalls += 1;
      if (authError) throw authError;
      if (!session) {
        res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Authentication required.' }));
      }
      return session;
    },
    buildPreview: snapshot => {
      buildCalls += 1;
      return { readOnly: true, count: snapshot.localLeads.length };
    }
  };
  dependencies.loadCentralSnapshot = async () => centralSnapshot || ({ assignments: [], actions: [], tombstones: [], sourceCounts: { assignments: 0, stageActions: 0, tombstones: 0, canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED' } });
  if (maxBytes !== undefined) dependencies.maxBytes = maxBytes;
  return {
    req, res, dependencies,
    stats: () => ({ authCalls, buildCalls }),
    send: async chunks => {
      const pending = handleLeadReconciliationPreview(req, res, dependencies);
      await new Promise(resolve => setImmediate(resolve));
      for (const chunk of chunks) req.emit('data', chunk);
      req.emit('end');
      await pending;
      for (let attempt = 0; attempt < 5 && !res.writableEnded; attempt += 1) await new Promise(resolve => setImmediate(resolve));
      return JSON.parse(res.body || '{}');
    }
  };
}

test('authorized Admin receives a read-only preview and no-store response', async () => {
  const h = harness();
  const result = await h.send([JSON.stringify({ baselineLeads: [], localLeads: [{ id: 'L1' }] })]);
  assert.equal(h.res.status, 200);
  assert.equal(h.res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(result, { ok: true, preview: { readOnly: true, count: 1 }, sourceCounts: { assignments: 0, stageActions: 0, tombstones: 0, canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED' } });
  assert.deepEqual(h.stats(), { authCalls: 1, buildCalls: 1 });
});

test('unauthorized request stops before reading or building the snapshot', async () => {
  const h = harness({ session: null });
  const pending = handleLeadReconciliationPreview(h.req, h.res, h.dependencies);
  await pending;
  assert.equal(h.stats().authCalls, 1);
  assert.equal(h.stats().buildCalls, 0);
  assert.equal(h.res.status, 401);
  assert.equal(h.req.listenerCount('data'), 0);
});

test('malformed JSON and missing required arrays are rejected', async () => {
  const malformed = harness();
  await malformed.send(['{broken']);
  assert.equal(malformed.res.status, 400);

  const missing = harness();
  await missing.send([JSON.stringify({ localLeads: [] })]);
  assert.equal(missing.res.status, 400);
  assert.equal(missing.stats().buildCalls, 0);
});

test('oversized request is rejected without destroying the request socket', async () => {
  const h = harness({ maxBytes: 8 });
  const pending = handleLeadReconciliationPreview(h.req, h.res, h.dependencies);
  await new Promise(resolve => setImmediate(resolve));
  h.req.emit('data', Buffer.from('123456789'));
  h.req.emit('end');
  await pending;
  assert.equal(h.res.status, 413);
  assert.equal(h.stats().buildCalls, 0);
});

test('authentication dependency failure returns a safe server error', async () => {
  const h = harness({ authError: new Error('private detail') });
  await handleLeadReconciliationPreview(h.req, h.res, h.dependencies);
  assert.equal(h.res.status, 500);
  assert.equal(h.res.body.includes('private detail'), false);
});

test('default request size limit is one MiB', () => {
  assert.equal(DEFAULT_MAX_BYTES, 1024 * 1024);
});

test('central assignments and tombstones override browser-supplied support records', async () => {
  const centralSnapshot = {
    assignments: [{ lead_id: 'L1', assignee_id: null, assignee_name: null }],
    actions: [{ lead_id: 'L1', activity_type: 'STAGE_RESET', activity_data: { newStage: 'NEW' } }],
    tombstones: [{ record_type: 'lead', record_id: 'CENTRAL-DELETED' }],
    sourceCounts: { assignments: 1, stageActions: 1, tombstones: 1, canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED' }
  };
  const h = harness({ centralSnapshot });
  let received;
  h.dependencies.buildPreview = snapshot => {
    received = snapshot;
    return { readOnly: true, central: true };
  };
  const result = await h.send([JSON.stringify({
    baselineLeads: [],
    localLeads: [{ id: 'L1' }],
    assignments: [{ lead_id: 'L1', assignee_id: 'BROWSER-SPOOF' }],
    actions: [{ lead_id: 'L1', activity_type: 'STAGE_UPDATE' }],
    tombstones: [{ record_type: 'lead', record_id: 'LOCAL-DELETED' }]
  })]);
  assert.equal(received.assignments[0].assignee_id, null);
  assert.equal(received.actions[0].activity_type, 'STAGE_RESET');
  assert.deepEqual(received.tombstones.map(row => row.record_id).sort(), ['CENTRAL-DELETED', 'LOCAL-DELETED']);
  assert.equal(result.sourceCounts.assignments, 1);
});

test('central source failure blocks partial reconciliation preview', async () => {
  const h = harness();
  h.dependencies.loadCentralSnapshot = async () => { const error = new Error('private detail'); error.status = 503; throw error; };
  const result = await h.send([JSON.stringify({ baselineLeads: [], localLeads: [] })]);
  assert.equal(h.res.status, 503);
  assert.equal(result.ok, false);
  assert.equal(result.error.includes('private detail'), false);
  assert.equal(h.stats().buildCalls, 0);
});


test('metadata-only report is Admin-gated, downloadable and excludes lead PII', async () => {
  const centralSnapshot = {
    assignments: [{ lead_id: 'L-1', assignee_id: 'EMP-2', assignee_name: 'STAFF NAME', updated_at: '2026-12-06T10:00:00.000Z' }],
    actions: [{ lead_id: 'L-1', activity_type: 'STAGE_UPDATE', created_at: '2026-12-06T11:00:00.000Z' }],
    tombstones: [{ record_type: 'lead', record_id: 'L-OLD', deleted_at: '2026-12-06T12:00:00.000Z' }],
    sourceCounts: { assignments: 1, stageActions: 1, tombstones: 1, canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED' }
  };
  const h = harness({ centralSnapshot });
  h.dependencies.responseMode = 'report';
  h.dependencies.reportBuilder = buildSafeLeadReconciliationReport;
  h.dependencies.buildPreview = () => ({
    readOnly: true,
    summary: { uniqueIds: 1, readyCount: 1, blockedCount: 0, conflictCount: 0 },
    records: [{ id: 'L-1', decision: 'KEEP', ready: true, source: 'LOCAL_CUSTOM', version: 2, conflictCodes: [], proposedLead: { clientName: 'PRIVATE CLIENT', phone: '9999999999', email: 'private@example.com' } }],
    conflicts: [{ code: 'MISSING_CLIENT_NAME', id: 'L-2', message: 'PRIVATE CLIENT 9999999999 private@example.com' }]
  });
  const result = await h.send([JSON.stringify({
    baselineLeads: [{ id: 'L-1', clientName: 'PRIVATE CLIENT', phone: '9999999999', created_at: '2026-12-05T09:00:00.000Z' }],
    localLeads: [{ id: 'L-1', clientName: 'PRIVATE CLIENT', phone: '9999999999', email: 'private@example.com', updatedAt: '2026-12-06T09:30:00.000Z' }],
    tombstones: []
  })]);
  assert.equal(h.res.status, 200);
  assert.match(h.res.headers['Content-Disposition'], /^attachment; filename="bnr-lead-reconciliation-dry-run-/);
  assert.equal(h.res.headers['Cache-Control'], 'no-store');
  assert.equal(result.reportType, 'BNR_LEAD_RECONCILIATION_DRY_RUN');
  assert.equal(result.privacy.includesClientNames, false);
  assert.equal(result.privacy.includesPhoneNumbers, false);
  assert.equal(result.privacy.includesEmailAddresses, false);
  assert.equal(result.sources.baselineLeads.timestamps.earliest, '2026-12-05T09:00:00.000Z');
  assert.equal(result.sources.localLeads.timestamps.latest, '2026-12-06T09:30:00.000Z');
  assert.equal(result.sources.centralAssignments.updatedAt.latest, '2026-12-06T10:00:00.000Z');
  assert.equal(result.sources.centralStageActions.createdAt.latest, '2026-12-06T11:00:00.000Z');
  assert.equal(result.sources.centralLeadTombstones.deletedAt.latest, '2026-12-06T12:00:00.000Z');
  const serialized = JSON.stringify(result);
  for (const secret of ['PRIVATE CLIENT', '9999999999', 'private@example.com', 'proposedLead', 'PRIVATE CLIENT 9999999999']) {
    assert.equal(serialized.includes(secret), false, 'report excludes ' + secret);
  }
  assert.equal(result.records[0].id, 'L-1');
  assert.deepEqual(result.conflicts, [{ code: 'MISSING_CLIENT_NAME', id: 'L-2' }]);
});

test('report mode still rejects unauthenticated users before reading request data', async () => {
  const h = harness({ session: null });
  h.dependencies.responseMode = 'report';
  h.dependencies.reportBuilder = buildSafeLeadReconciliationReport;
  await handleLeadReconciliationPreview(h.req, h.res, h.dependencies);
  assert.equal(h.res.status, 401);
  assert.equal(h.req.listenerCount('data'), 0);
  assert.equal(h.stats().buildCalls, 0);
});

test('browser-supplied canonical rows are ignored unless loaded by the trusted server source', async () => {
  const h = harness();
  let received;
  h.dependencies.buildPreview = snapshot => {
    received = snapshot;
    return { readOnly: true };
  };
  await h.send([JSON.stringify({
    baselineLeads: [],
    localLeads: [],
    canonicalLeads: [{ id: 'SPOOFED-CANONICAL', client_name: 'Untrusted' }]
  })]);
  assert.deepEqual(received.canonicalLeads, []);

  const trusted = harness({
    centralSnapshot: {
      assignments: [], actions: [], tombstones: [],
      canonicalLeads: [{ id: 'SERVER-CANONICAL', client_name: 'Trusted' }],
      sourceCounts: { assignments: 0, stageActions: 0, tombstones: 0, canonicalLeads: 1 }
    }
  });
  let trustedReceived;
  trusted.dependencies.buildPreview = snapshot => {
    trustedReceived = snapshot;
    return { readOnly: true };
  };
  await trusted.send([JSON.stringify({ baselineLeads: [], localLeads: [] })]);
  assert.deepEqual(trustedReceived.canonicalLeads, [{ id: 'SERVER-CANONICAL', client_name: 'Trusted' }]);
});
