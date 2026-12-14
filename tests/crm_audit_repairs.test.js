'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEB = path.join(ROOT, 'web');

test('local OTP password reset verifies and updates accounts without ReferenceError', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bnr-auth-reset-'));
  try {
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tempDir, 'node_modules'), 'dir');
    for (const file of ['auth_store.js', 'supabase_employee_store.js', 'supabase_session_store.js', 'brevo_email_service.js', 'persistence_adapter.js']) {
      fs.copyFileSync(path.join(WEB, file), path.join(tempDir, file));
    }
    const authStore = require(path.join(tempDir, 'auth_store.js'));
    const created = authStore.createEmployeeAccount('ADMIN', {
      name: 'Reset Regression Agent',
      role: 'SALES_AGENT',
      email: 'reset-regression@example.invalid',
      phone: '9898989898'
    });
    assert.equal(created.success, true);

    const requested = authStore.issuePasswordResetOtp(created.employee.id);
    assert.equal(requested.success, true);
    assert.match(String(requested.otp), /^\d{6}$/);

    const verified = authStore.verifyPasswordResetOtp(created.employee.id, requested.otp, 'StrongPass!2026');
    assert.equal(verified.success, true);

    const login = authStore.authenticateUser(created.employee.id, 'StrongPass!2026');
    assert.equal(login.success, true);
    assert.equal(login.user.id, created.employee.id);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('broker_connect_supabase_store.setPermissions persists managerCanDelete when provided', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = global.fetch;
  const savedKeys = [];

  process.env.SUPABASE_URL = 'https://example-project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  global.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    savedKeys.push({ key: body.setting_key, enabled: body.setting_value.enabled });
    return { ok: true, status: 201, text: async () => '' };
  };

  try {
    const store = require('../web/broker_connect_supabase_store.js');
    const result = await store.setPermissions({
      managerCanEdit: true,
      associateCanEdit: false,
      managerCanDelete: true
    });
    assert.equal(result.managerCanDelete, true);
    assert.deepEqual(savedKeys, [
      { key: 'managerCanEdit', enabled: true },
      { key: 'associateCanEdit', enabled: false },
      { key: 'managerCanDelete', enabled: true }
    ]);
  } finally {
    global.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('server assets handler guards against directory traversal and role regex uses real whitespace', () => {
  const server = fs.readFileSync(path.join(WEB, 'server.js'), 'utf8');
  const pushDelivery = fs.readFileSync(path.join(WEB, 'push_delivery.js'), 'utf8');
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');

  assert.match(server, /const assetsRoot = path\.resolve\(PUBLIC_DIR, 'assets'\) \+ path\.sep;/);
  assert.match(server, /if \(!assetPath\.startsWith\(assetsRoot\)\)/);
  assert.equal(server.includes('[\\\\s-]+'), false);
  assert.equal(pushDelivery.includes('[\\\\r\\\\n\\\\t]+'), false);
  assert.equal(html.includes('/\\\\s+/'), false);
  assert.equal(html.includes('[\\\\s-]+'), false);
});

test('site-visit modal selects associates with valid datetime-local format and photo upload persists to server', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const siteVisitStart = html.indexOf('function openAddSiteVisitModal()');
  const siteVisitEnd = html.indexOf('async function retrySiteVisitScheduling', siteVisitStart);
  const siteVisitSection = html.slice(siteVisitStart, siteVisitEnd);

  assert.match(siteVisitSection, /activeAssociates/);
  assert.equal(siteVisitSection.includes("value = 'Tomorrow, 3:30 PM'"), false);
  assert.match(siteVisitSection, /pad2\(defaultVisitDate\.getMinutes\(\)\)/);

  const photoStart = html.indexOf('function handleDossierDirectPhotoUpload(event)');
  const photoEnd = html.indexOf('function formatExecutiveDesignation', photoStart);
  const photoSection = html.slice(photoStart, photoEnd);
  assert.match(photoSection, /await persistPropertyToServer\(prop\)/);
  assert.match(photoSection, /prop\.images = originalImages/);
});
