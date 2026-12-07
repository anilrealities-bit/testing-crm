'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { TextEncoder } = require('node:util');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'bnr-data-safety-export.js'), 'utf8');
function loadApi() {
  const window = {};
  vm.runInNewContext(source, { window, crypto: webcrypto, TextEncoder, Date, Set, Map, Object, Array, String, RegExp, Error });
  return window.BnrDataSafetyExport;
}

test('full-fidelity backup preserves contact fields and never mutates source Local Storage', async () => {
  const api = loadApi();
  const original = JSON.stringify([{ id: 'lead-1', clientName: 'Test Client', phone: '+919999999999', email: 'client@example.test' }]);
  const values = new Map([[api.DATA_KEYS.leads, original]]);
  const storage = { getItem(key) { return values.has(key) ? values.get(key) : null; } };
  const backup = await api.createFullBackupSnapshot({ storage, isAuthorizedAdmin: () => true });
  assert.equal(backup.manifest.format, 'BNR_FULL_LOCAL_BACKUP');
  assert.equal(backup.manifest.redaction.applied, false);
  assert.equal(backup.files.leads.data[0].clientName, 'Test Client');
  assert.equal(backup.files.leads.data[0].phone, '+919999999999');
  assert.equal(backup.files.leads.data[0].email, 'client@example.test');
  assert.equal(values.get(api.DATA_KEYS.leads), original);
  assert.equal(backup.manifest.completeness, 'complete', 'absent optional keys are valid when all keys were checked');
  assert.equal(backup.manifest.storageKeysAbsent, Object.keys(api.DATA_KEYS).length - 1);
  assert.equal(backup.manifest.storageKeysPresent, 1);
  assert.equal(backup.manifest.storageKeysInvalid, 0);
});

test('full-fidelity backup requires explicit admin authorization', async () => {
  const api = loadApi();
  await assert.rejects(
    api.createFullBackupSnapshot({ storage: { getItem: () => null }, isAuthorizedAdmin: () => false }),
    /Admin authorization required/
  );
});

test('full-fidelity backup reports invalid JSON instead of silently exporting it', async () => {
  const api = loadApi();
  const values = new Map([[api.DATA_KEYS.leads, '{broken']]);
  const backup = await api.createFullBackupSnapshot({
    storage: { getItem: key => values.has(key) ? values.get(key) : null },
    isAuthorizedAdmin: () => true
  });
  assert.equal(backup.manifest.storageKeysInvalid, 1);
  assert.equal(backup.manifest.complete, false);
  assert.equal(backup.manifest.errors[0].code, 'INVALID_JSON');
});
