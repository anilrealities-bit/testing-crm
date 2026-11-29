'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('Supabase employee store uses privileged server-only RPCs and maps account credentials', async () => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const oldFetch = global.fetch;
  const calls = [];
  process.env.SUPABASE_URL = 'https://bnr-test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'server-only-test-secret';

  global.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/rpc/bnr_auth_lookup')) {
      return {
        ok: true, status: 200,
        text: async () => JSON.stringify({
          id: 'BNR-TEST-001', name: 'Test User', role: 'SALES_AGENT',
          email: 'test@example.invalid', phone: '9000000000', status: 'ACTIVE',
          passwordHash: '$2b$08$test', temporaryPasswordHash: null,
          mustChangePassword: false, tempPasswordExpiresAt: null
        })
      };
    }
    if (url.endsWith('/rpc/bnr_auth_issue_password_reset')) {
      return { ok: true, status: 200, text: async () => 'true' };
    }
    throw new Error('Unexpected RPC: ' + url);
  };

  try {
    const store = require('../web/supabase_employee_store');
    const account = await store.findAccount('BNR-TEST-001');
    assert.equal(account.id, 'BNR-TEST-001');
    assert.equal(account.passwordHash, '$2b$08$test');
    assert.equal(account.status, 'ACTIVE');

    const saved = await store.issuePasswordReset(account.id, 'a'.repeat(64), String(Date.now() + 600000));
    assert.equal(saved, true);
    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.equal(call.options.method, 'POST');
      assert.equal(call.options.headers.Authorization, 'Bearer server-only-test-secret');
      assert.equal(call.options.headers.apikey, 'server-only-test-secret');
    }
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      p_user_id: 'BNR-TEST-001',
      p_otp_hash: 'a'.repeat(64),
      p_expires_at: calls[1].options.body ? JSON.parse(calls[1].options.body).p_expires_at : ''
    });
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
    delete require.cache[require.resolve('../web/supabase_employee_store')];
  }
});
