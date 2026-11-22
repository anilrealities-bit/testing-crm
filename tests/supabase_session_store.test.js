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
