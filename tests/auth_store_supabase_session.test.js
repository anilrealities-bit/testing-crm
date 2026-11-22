'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test('auth store persists, verifies, and revokes Supabase-backed sessions', async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const previousFetch = global.fetch;
  const calls = [];
  const rows = new Map();
  const token = 'auth-store-integration-test-token';

  process.env.SUPABASE_URL = 'https://example-project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-role-key';

  global.fetch = async (url, options) => {
    calls.push({ url, options });
    const parsed = new URL(url);
    const digest = parsed.searchParams.get('token_hash')?.replace('eq.', '');
    if (options.method === 'POST') {
      const row = JSON.parse(options.body);
      rows.set(row.token_hash, row);
      return { ok: true, status: 201, text: async () => '' };
    }
    if (options.method === 'GET') {
      const row = rows.get(digest);
      const valid = row && row.revoked_at === null && Date.parse(row.expires_at) > Date.now();
      return { ok: true, status: 200, text: async () => JSON.stringify(valid ? [row] : []) };
    }
    if (options.method === 'PATCH') {
      const row = rows.get(digest);
      if (row) row.revoked_at = JSON.parse(options.body).revoked_at;
      return { ok: true, status: 204, text: async () => '' };
    }
    throw new Error('Unexpected Supabase method: ' + options.method);
  };

  try {
    // Load only after test credentials and the mocked transport are installed.
    const authStore = require('../web/auth_store');
    const session = await authStore.createSessionToken({
      id: 'BNR-TEST-SESSION',
      name: 'Session Test',
      role: 'SALES_AGENT',
      email: 'session-test@example.invalid',
      phone: '9000000000',
      avatar: 'ST'
    }, 'Node Integration Test');

    assert.ok(session.token);
    const digest = crypto.createHash('sha256').update(session.token).digest('hex');
    assert.equal(rows.has(digest), true, 'login must persist the hashed session remotely');
    assert.equal(Object.hasOwn(rows.get(digest), 'token'), false, 'raw token must not be stored remotely');

    const verified = await authStore.getSession(session.token);
    assert.equal(verified.user.id, 'BNR-TEST-SESSION');
    assert.equal(verified.role, 'SALES_AGENT');

    await authStore.destroySessionToken(session.token);
    assert.ok(rows.get(digest).revoked_at, 'logout must mark the remote session revoked');

    const rejected = await authStore.getSession(session.token);
    assert.equal(rejected, null, 'revoked session must no longer authenticate');
    assert.deepEqual(calls.map(call => call.options.method), ['POST', 'GET', 'PATCH', 'GET']);
  } finally {
    global.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  }
});
