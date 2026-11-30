'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../web/supabase_session_store');

test('session token is stored as a SHA-256 digest, never as plaintext', () => {
  const token = 'test-session-token';
  const digest = store.tokenDigest(token);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, token);
  assert.equal(store.tokenDigest(token), digest);
});

test('adapter fails closed to unconfigured state without server credentials', async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    assert.equal(store.isConfigured(), false);
    assert.equal(await store.saveSession({
      token: 'test-session-token',
      agentId: 'BNR-TEST-001',
      user: { id: 'BNR-TEST-001', name: 'Test', role: 'ASSOCIATE' },
      role: 'ASSOCIATE',
      loginAtMs: Date.now(),
      expiresAt: Date.now() + 60_000
    }), false);
    assert.equal(await store.findSession('test-session-token'), null);
    assert.equal(await store.revokeSession('test-session-token'), false);
  } finally {
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  }
});


test('configured adapter writes only a token digest and maps a fetched session', async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const previousFetch = global.fetch;
  const calls = [];
  const token = 'runtime-test-session-token';
  const session = {
    token,
    agentId: 'BNR-TEST-002',
    user: { id: 'BNR-TEST-002', name: 'Runtime Test', role: 'ASSOCIATE', email: 'test@example.invalid' },
    role: 'ASSOCIATE',
    device: 'Node Test',
    loginAtMs: Date.now(),
    expiresAt: Date.now() + 60_000
  };
  process.env.SUPABASE_URL = 'https://example-project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-role-key';
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (options.method === 'POST') return { ok: true, status: 201, text: async () => '' };
    if (options.method === 'GET') return {
      ok: true, status: 200,
      text: async () => JSON.stringify([{
        user_id: 'BNR-TEST-002', user_name: 'Runtime Test', user_role: 'ASSOCIATE',
        user_email: 'test@example.invalid', user_phone: null, user_avatar: null,
        device: 'Node Test', login_at: new Date(session.loginAtMs).toISOString(),
        expires_at: new Date(session.expiresAt).toISOString(), revoked_at: null
      }])
    };
    if (options.method === 'PATCH') return { ok: true, status: 204, text: async () => '' };
    throw new Error('Unexpected HTTP method');
  };
  try {
    assert.equal(store.isConfigured(), true);
    assert.equal(await store.saveSession(session), true);
    const saved = JSON.parse(calls[0].options.body);
    assert.equal(saved.token_hash, store.tokenDigest(token));
    assert.equal(Object.hasOwn(saved, 'token'), false);
    assert.equal(calls[0].options.headers.Authorization, 'Bearer test-only-service-role-key');

    const found = await store.findSession(token);
    assert.equal(found.token, token);
    assert.equal(found.agentId, 'BNR-TEST-002');
    assert.equal(found.role, 'ASSOCIATE');
    assert.equal(await store.revokeSession(token), true);
    assert.equal(calls[2].options.method, 'PATCH');
    assert.match(calls[2].options.body, /revoked_at/);
  } finally {
    global.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  }
});
