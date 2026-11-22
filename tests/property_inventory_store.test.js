'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPropertyInventoryStore } = require('../web/property_inventory_store');

function makeStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bnr-inventory-test-'));
  const inventoryPath = path.join(dir, 'inventory.json');
  const baselinePath = path.join(dir, 'data_properties.js');
  const baseline = Array.from({ length: 100 }, (_, i) => ({
    id: 'BASE-' + String(i + 1).padStart(3, '0'),
    title: 'Baseline property ' + (i + 1),
    building: 'Building ' + (i + 1),
    location: 'Mumbai',
    area: (1000 + i) + ' sq.ft',
    price: '₹ ' + (1 + i) + ' Cr'
  }));
  fs.writeFileSync(
    baselinePath,
    'window.BNR_INITIAL_104_PROPERTIES = ' + JSON.stringify(baseline) + ';\n',
    'utf8'
  );
  return {
    dir,
    baseline,
    store: createPropertyInventoryStore({ inventoryPath, baselinePath })
  };
}

test('initializes a missing inventory from a validated 100-record baseline', () => {
  const ctx = makeStore();
  try {
    const records = ctx.store.loadProperties();
    assert.equal(records.length, 100);
    assert.equal(records[0].id, 'BASE-001');
    assert.ok(fs.existsSync(path.join(ctx.dir, 'inventory.json')));
  } finally { fs.rmSync(ctx.dir, { recursive: true, force: true }); }
});

test('creates a new property and rejects duplicate IDs', () => {
  const ctx = makeStore();
  try {
    const record = { id: 'NEW-001', title: 'New listing' };
    const result = ctx.store.createProperty(record);
    assert.equal(result.created, true);
    assert.equal(ctx.store.loadProperties()[0].id, 'NEW-001');
    assert.throws(() => ctx.store.createProperty(record), /already exists/);
  } finally { fs.rmSync(ctx.dir, { recursive: true, force: true }); }
});

test('updates only an existing property', () => {
  const ctx = makeStore();
  try {
    const updated = { ...ctx.baseline[0], title: 'Updated title' };
    ctx.store.updateProperty(updated);
    assert.equal(ctx.store.loadProperties().find(p => p.id === updated.id).title, 'Updated title');
    assert.throws(() => ctx.store.updateProperty({ id: 'MISSING-1', title: 'No record' }), /not found/);
  } finally { fs.rmSync(ctx.dir, { recursive: true, force: true }); }
});

test('bulk add skips duplicate IDs and matching property signatures', () => {
  const ctx = makeStore();
  try {
    const duplicateId = { ...ctx.baseline[0], title: 'Changed title but same ID' };
    const duplicateSignature = { ...ctx.baseline[1], id: 'OTHER-ID' };
    const fresh = { id: 'NEW-002', title: 'Unique listing', building: 'Unique Tower', location: 'Worli', area: '2500 sq.ft', price: '₹ 8 Cr' };
    const result = ctx.store.addProperties([duplicateId, duplicateSignature, fresh]);
    assert.equal(result.savedProperties.length, 1);
    assert.equal(result.skippedDuplicates.length, 2);
    assert.ok(ctx.store.loadProperties().some(p => p.id === 'NEW-002'));
  } finally { fs.rmSync(ctx.dir, { recursive: true, force: true }); }
});

test('single and bulk deletion report exact removed counts', () => {
  const ctx = makeStore();
  try {
    assert.deepEqual(ctx.store.deleteProperty('BASE-001'), { deleted: true, count: 99 });
    assert.deepEqual(ctx.store.deleteProperty('NO-SUCH-ID'), { deleted: false, count: 99 });
    assert.deepEqual(ctx.store.deleteProperties(['BASE-002', 'BASE-003']), { deletedCount: 2, count: 97 });
    assert.throws(() => ctx.store.deleteProperties(['BASE-004', 'BASE-004']), /Duplicate property IDs/);
  } finally { fs.rmSync(ctx.dir, { recursive: true, force: true }); }
});

test('refuses an invalid baseline and preserves malformed existing inventory', () => {
  const ctx = makeStore();
  try {
    fs.writeFileSync(path.join(ctx.dir, 'data_properties.js'), 'window.BNR_INITIAL_104_PROPERTIES = [];\n', 'utf8');
    assert.throws(() => ctx.store.loadProperties(), /baseline failed validation/);
    fs.writeFileSync(path.join(ctx.dir, 'inventory.json'), '{bad json', 'utf8');
    assert.throws(() => ctx.store.loadProperties(), SyntaxError);
  } finally { fs.rmSync(ctx.dir, { recursive: true, force: true }); }
});
