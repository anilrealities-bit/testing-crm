'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCentralLeadSnapshotLoader, PAGE_SIZE } = require('../web/central_lead_snapshot');

test('central snapshot loader reads only approved support tables with server credentials', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: new URL(url), options });
    const table = new URL(url).pathname.split('/').pop();
    const rows = {
      lead_assignments: [{ lead_id: 'L1', assignee_id: null, assignee_name: null }],
      bnr_lead_actions: [
        { lead_id: 'L1', activity_type: 'STAGE_RESET', activity_data: { newStage: 'NEW' }, created_at: '2026-12-07T00:00:00Z' },
        { lead_id: 'L1', activity_type: 'FIRST_CONTACT', activity_data: {}, created_at: '2026-12-07T00:01:00Z' }
      ],
      bnr_deleted_record_tombstones: [{ record_type: 'lead', record_id: 'L2', deleted_at: '2026-12-07T00:02:00Z' }]
    };
    return { ok: true, json: async () => rows[table] || [] };
  };
  const load = createCentralLeadSnapshotLoader({
    env: { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-secret' },
    fetchImpl
  });
  const result = await load();
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.equal(call.options.method, 'GET');
    assert.equal(call.options.headers.apikey, 'server-secret');
    assert.equal(call.options.headers.Authorization, 'Bearer server-secret');
    assert.equal(call.options.headers.Range, '0-' + (PAGE_SIZE - 1));
    assert.equal(call.url.origin, 'https://project.supabase.co');
  }
  assert.equal(result.assignments.length, 1);
  assert.equal(result.actions.length, 2);
  assert.equal(result.tombstones.length, 1);
  assert.equal(result.sourceCounts.stageActions, 1);
  assert.equal(result.sourceCounts.canonicalLeads, 'NOT_INCLUDED_TABLE_NOT_APPLIED');
});

test('missing server credentials fail closed without making requests', async () => {
  let calls = 0;
  const load = createCentralLeadSnapshotLoader({ env: {}, fetchImpl: async () => { calls += 1; } });
  await assert.rejects(load, /Central reconciliation source is not configured/);
  assert.equal(calls, 0);
});

test('a failed central table read blocks the entire preview snapshot', async () => {
  const load = createCentralLeadSnapshotLoader({
    env: { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-secret' },
    fetchImpl: async () => ({ ok: false, status: 403 })
  });
  await assert.rejects(load, /central reconciliation source could not be read/i);
});

test('loader requests only explicit minimal lead-support columns', async () => {
  const urls = [];
  const load = createCentralLeadSnapshotLoader({
    env: { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-secret' },
    fetchImpl: async url => {
      urls.push(new URL(url));
      return { ok: true, json: async () => [] };
    }
  });
  await load();
  const selectFields = urls.map(url => url.searchParams.get('select'));
  assert.ok(selectFields.includes('lead_id,manager_id,assignee_id,assignee_name,assignee_role,updated_at'));
  assert.ok(selectFields.includes('lead_id,activity_type,activity_data,created_at,updated_at'));
  assert.ok(selectFields.includes('record_type,record_id,deleted_at'));
  assert.ok(urls.every(url => !url.searchParams.has('select') || !url.searchParams.get('select').includes('*')));
});
