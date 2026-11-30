'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createJsonFileStore, createAwsPersistenceAdapter } = require('../web/persistence_adapter');

function temporaryStore(validate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bnr-persistence-test-'));
  const filePath = path.join(dir, 'private', 'records.json');
  return { dir, store: createJsonFileStore({ filePath, validate }), filePath };
}

test('returns fallback when a JSON store does not exist', () => {
  const { dir, store } = temporaryStore(Array.isArray);
  try { assert.deepEqual(store.read([]), []); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('writes atomically and reads the same structured data', () => {
  const { dir, store, filePath } = temporaryStore(value => Array.isArray(value));
  try {
    const records = [{ id: 'BNR-TEST-001', status: 'ACTIVE' }];
    assert.equal(store.write(records), true);
    assert.deepEqual(store.read([]), records);
    assert.equal((fs.statSync(filePath).mode & 0o777), 0o600);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('rejects invalid data without replacing valid stored data', () => {
  const { dir, store } = temporaryStore(Array.isArray);
  try {
    store.write([{ id: 'safe' }]);
    assert.throws(() => store.write({ invalid: true }), /schema validation/);
    assert.deepEqual(store.read([]), [{ id: 'safe' }]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('surfaces malformed JSON rather than silently resetting records', () => {
  const { dir, store, filePath } = temporaryStore(Array.isArray);
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, '{broken', 'utf8');
    assert.throws(() => store.read([]), SyntaxError);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('fails closed when AWS adapter is requested before approval/configuration', () => {
  assert.throws(() => createAwsPersistenceAdapter(), /AWS persistence is not enabled/);
});

test('rejects relative file paths instead of silently resolving them', () => {
  assert.throws(
    () => createJsonFileStore({ filePath: 'web/private.json', validate: Array.isArray }),
    /absolute filePath/
  );
});
