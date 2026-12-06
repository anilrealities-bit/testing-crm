'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { handleLeadReconciliationPreview, DEFAULT_MAX_BYTES } = require('../web/lead_reconciliation_route');

function harness({ session = { role: 'ADMIN' }, authError = null, maxBytes } = {}) {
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
      return JSON.parse(res.body || '{}');
    }
  };
}

test('authorized Admin receives a read-only preview and no-store response', async () => {
  const h = harness();
  const result = await h.send([JSON.stringify({ baselineLeads: [], localLeads: [{ id: 'L1' }] })]);
  assert.equal(h.res.status, 200);
  assert.equal(h.res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(result, { ok: true, preview: { readOnly: true, count: 1 } });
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
