'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCanonicalLeadApi } = require('../web/canonical_lead_api');

function harness() {
  return {
    response: {
      status: 0, headers: {}, body: '',
      writeHead(status, headers) { this.status = status; this.headers = headers || {}; },
      end(body) { this.body = body || ''; }
    },
    read() { return JSON.parse(this.response.body || '{}'); }
  };
}
function session(role = 'ASSOCIATE', id = 'AGENT-1') {
  return { role, agentId: id, agentName: 'Test User' };
}
function fakeDb(seed = {}) {
  const state = {
    leads: seed.leads || [],
    assignments: seed.assignments || [],
    tombstones: seed.tombstones || []
  };
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    const parsed = new URL(url);
    const table = parsed.pathname.split('/').pop();
    let rows = state[table === 'bnr_leads' ? 'leads' : table === 'lead_assignments' ? 'assignments' : 'tombstones'] || [];
    const params = parsed.searchParams;
    for (const [key, value] of params.entries()) {
      if (key === 'select' || key === 'order' || key === 'limit') continue;
      const [op, expected] = value.split('.', 2);
      rows = rows.filter(row => op === 'eq' && String(row[key] ?? '') === expected);
    }
    if (options.method === 'POST') {
      const body = JSON.parse(options.body);
      if (!state.leads.some(row => row.id === body.id)) {
        state.leads.push({ ...body, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
        rows = [state.leads[state.leads.length - 1]];
      } else rows = [];
    } else if (options.method === 'PATCH') {
      const patch = JSON.parse(options.body);
      rows = rows.map(row => Object.assign(row, patch));
    }
    return {
      ok: true, status: 200,
      async text() { return JSON.stringify(rows); }
    };
  };
  return { state, calls, fetchImpl };
}
async function invoke(api, method, path, actor, body = {}, headers = {}) {
  const h = harness();
  await api.handle({ method, body }, h.response, actor, path, headers);
  return { ...h, data: h.read() };
}

test('associate list is filtered by authoritative assignment and excludes tombstones', async () => {
  const db = fakeDb({
    leads: [
      { id: 'a', client_name: 'Assigned', legacy_agent_id: 'OLD', data: { clientName: 'Assigned' }, version: 1 },
      { id: 'b', client_name: 'Legacy', legacy_agent_id: 'AGENT-1', data: { clientName: 'Legacy' }, version: 1 },
      { id: 'c', client_name: 'Other', legacy_agent_id: 'AGENT-2', data: { clientName: 'Other' }, version: 1 },
      { id: 'd', client_name: 'Deleted', legacy_agent_id: 'AGENT-1', data: { clientName: 'Deleted' }, version: 1 }
    ],
    assignments: [{ lead_id: 'a', assignee_id: 'AGENT-2' }],
    tombstones: [{ record_type: 'lead', record_id: 'd' }]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'server-secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'GET', '/api/leads', session());
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.data.leads.map(x => x.id), ['b']);
  assert.ok(db.calls.every(call => call.options.headers.Authorization === 'Bearer server-secret'));
});

test('management list can read all non-deleted canonical leads', async () => {
  const db = fakeDb({ leads: [{ id: 'a', client_name: 'A', data: {}, version: 1 }, { id: 'b', client_name: 'B', data: {}, version: 1 }] });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'GET', '/api/leads', session('MANAGER', 'M1'));
  assert.equal(result.data.leads.length, 2);
});

test('create requires a stable id and preserves unknown payload fields', async () => {
  const db = fakeDb();
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const missing = await invoke(api, 'POST', '/api/leads', session('ADMIN', 'ADM'), { clientName: 'A' });
  assert.equal(missing.response.status, 400);
  const created = await invoke(api, 'POST', '/api/leads', session('ADMIN', 'ADM'), {
    id: 'lead-1', clientName: 'A', email: 'a@example.test', source: 'Referral', customField: { keep: true }
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.lead.email, 'a@example.test');
  assert.deepEqual(created.data.lead.customField, { keep: true });
  assert.equal(db.state.leads.length, 1);
});

test('associate cannot spoof another owner during lead creation', async () => {
  const db = fakeDb();
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'POST', '/api/leads', session('ASSOCIATE', 'AGENT-1'), {
    id: 'associate-created', clientName: 'My Lead', agentId: 'AGENT-2', agentName: 'Other User'
  });
  assert.equal(result.response.status, 201);
  assert.equal(result.data.lead.agentId, 'AGENT-1');
  assert.equal(result.data.lead.agentName, 'Test User');
});

test('create retry with the same id returns the existing record without duplication', async () => {
  const db = fakeDb();
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const payload = { id: 'stable-1', clientName: 'Retry Client' };
  await invoke(api, 'POST', '/api/leads', session('ADMIN', 'ADM'), payload);
  const retry = await invoke(api, 'POST', '/api/leads', session('ADMIN', 'ADM'), payload);
  assert.equal(retry.response.status, 200);
  assert.equal(retry.data.reused, true);
  assert.equal(db.state.leads.length, 1);
});

test('associate cannot replay an idempotency key to read another users lead', async () => {
  const db = fakeDb({
    leads: [{ id: 'private-1', client_name: 'Private Client', legacy_agent_id: 'AGENT-2', data: { clientName: 'Private Client' }, version: 1 }]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'POST', '/api/leads', session('ASSOCIATE', 'AGENT-1'), { id: 'private-1', clientName: 'Anything' });
  assert.equal(result.response.status, 403);
});

test('tombstoned lead IDs cannot be recreated', async () => {
  const db = fakeDb({ tombstones: [{ record_type: 'lead', record_id: 'deleted-1' }] });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'POST', '/api/leads', session('ADMIN', 'ADM'), { id: 'deleted-1', clientName: 'Deleted Client' });
  assert.equal(result.response.status, 409);
  assert.equal(db.state.leads.length, 0);
});

test('patch uses optimistic version and rejects stage writes', async () => {
  const db = fakeDb({ leads: [{ id: 'lead-1', client_name: 'Client', phone: '1', data: { clientName: 'Client', phone: '1' }, version: 2 }] });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const stale = await invoke(api, 'PATCH', '/api/leads/lead-1', session('ADMIN', 'ADM'), { version: 1, patch: { phone: '2' } });
  assert.equal(stale.response.status, 409);
  const stage = await invoke(api, 'PATCH', '/api/leads/lead-1', session('ADMIN', 'ADM'), { version: 2, patch: { status: 'CONVERTED' } });
  assert.equal(stage.response.status, 400);
});

test('missing canonical database configuration fails closed with 503', async () => {
  const api = createCanonicalLeadApi({ env: {}, fetchImpl: async () => { throw new Error('must not call'); } });
  const result = await invoke(api, 'GET', '/api/leads', session('ADMIN', 'ADM'));
  assert.equal(result.response.status, 503);
  assert.match(result.data.error, /not ready/i);
});


test('associate cannot edit a lead owned by another account', async () => {
  const db = fakeDb({
    leads: [{ id: 'private-edit', client_name: 'Private Client', phone: '1', legacy_agent_id: 'AGENT-2', data: { clientName: 'Private Client', phone: '1' }, version: 1 }]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'PATCH', '/api/leads/private-edit', session('ASSOCIATE', 'AGENT-1'), {
    version: 1, patch: { phone: '999' }
  });
  assert.equal(result.response.status, 403);
  assert.equal(db.state.leads[0].phone, '1');
  assert.equal(db.calls.some(call => call.options.method === 'PATCH'), false);
});

test('tombstoned lead cannot be edited through the canonical API', async () => {
  const db = fakeDb({
    leads: [{ id: 'deleted-edit', client_name: 'Deleted Client', phone: '1', legacy_agent_id: 'AGENT-1', data: { clientName: 'Deleted Client', phone: '1' }, version: 1 }],
    tombstones: [{ record_type: 'lead', record_id: 'deleted-edit' }]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'PATCH', '/api/leads/deleted-edit', session('ASSOCIATE', 'AGENT-1'), {
    version: 1, patch: { phone: '999' }
  });
  assert.equal(result.response.status, 404);
  assert.equal(db.state.leads[0].phone, '1');
  assert.equal(db.calls.some(call => call.options.method === 'PATCH'), false);
});

test('assigned associate can edit an allowed field with the current version', async () => {
  const db = fakeDb({
    leads: [{ id: 'owned-edit', client_name: 'My Client', phone: '1', legacy_agent_id: 'AGENT-1', data: { clientName: 'My Client', phone: '1' }, version: 2 }]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const result = await invoke(api, 'PATCH', '/api/leads/owned-edit', session('ASSOCIATE', 'AGENT-1'), {
    version: 2, patch: { phone: '222' }
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.data.lead.phone, '222');
  assert.equal(result.data.lead.version, 3);
  assert.equal(db.state.leads[0].phone, '222');
});

test('duplicate current assignment rows fail closed instead of choosing an arbitrary owner', async () => {
  const db = fakeDb({
    leads: [{ id: 'ambiguous-1', client_name: 'Ambiguous Client', legacy_agent_id: 'AGENT-1', data: { clientName: 'Ambiguous Client' }, version: 1 }],
    assignments: [
      { lead_id: 'ambiguous-1', assignee_id: 'AGENT-1' },
      { lead_id: 'ambiguous-1', assignee_id: 'AGENT-2' }
    ]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const list = await invoke(api, 'GET', '/api/leads', session('ASSOCIATE', 'AGENT-1'));
  assert.equal(list.response.status, 409);
  assert.equal(list.data.leads, undefined);
  const detail = await invoke(api, 'GET', '/api/leads/ambiguous-1', session('ASSOCIATE', 'AGENT-1'));
  assert.equal(detail.response.status, 409);
});

test('duplicate current assignment rows block edits and idempotent reuse', async () => {
  const db = fakeDb({
    leads: [{ id: 'ambiguous-2', client_name: 'Ambiguous Client', legacy_agent_id: 'AGENT-1', data: { clientName: 'Ambiguous Client' }, version: 1 }],
    assignments: [
      { lead_id: 'ambiguous-2', assignee_id: 'AGENT-1' },
      { lead_id: 'ambiguous-2', assignee_id: 'AGENT-2' }
    ]
  });
  const api = createCanonicalLeadApi({ env: { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'secret' }, fetchImpl: db.fetchImpl });
  const patch = await invoke(api, 'PATCH', '/api/leads/ambiguous-2', session('ADMIN', 'ADM'), {
    version: 1, patch: { phone: '999' }
  });
  assert.equal(patch.response.status, 409);
  assert.equal(db.state.leads[0].phone, undefined);
  const retry = await invoke(api, 'POST', '/api/leads', session('ADMIN', 'ADM'), {
    id: 'ambiguous-2', clientName: 'Ambiguous Client'
  });
  assert.equal(retry.response.status, 409);
  assert.equal(db.calls.some(call => call.options.method === 'PATCH'), false);
});
