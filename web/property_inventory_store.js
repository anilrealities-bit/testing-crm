'use strict';

const fs = require('fs');
const path = require('path');
const { createJsonFileStore } = require('./persistence_adapter');

const INVENTORY_PATH = path.resolve(__dirname, 'property_inventory_store.json');
const BASELINE_PATH = path.resolve(__dirname, 'data_properties.js');

function isPropertyList(value) {
  return Array.isArray(value) && value.every(item =>
    item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim()
  );
}

// Factory allows isolated temporary stores in tests without touching CRM data.
function createPropertyInventoryStore(options = {}) {
  const inventoryPath = options.inventoryPath || INVENTORY_PATH;
  const baselinePath = options.baselinePath || BASELINE_PATH;
  if (!path.isAbsolute(inventoryPath) || !path.isAbsolute(baselinePath)) {
    throw new TypeError('Inventory and baseline paths must be absolute.');
  }
  const store = createJsonFileStore({ filePath: inventoryPath, validate: isPropertyList });

  function loadBaseline() {
    const source = fs.readFileSync(baselinePath, 'utf8');
    const match = source.match(/window\\.BNR_INITIAL_104_PROPERTIES\\s*=\\s*(\\[[\\s\\S]*?\\]);\\s*\\n/);
    if (!match) throw new Error('Could not safely locate the verified property baseline.');
    const records = JSON.parse(match[1]);
    if (!isPropertyList(records) || records.length < 100) {
      throw new Error('Verified property baseline failed validation; refusing to initialize inventory.');
    }
    return records;
  }

  function loadProperties() {
    const existing = store.read(null);
    if (existing !== null) return existing;
    const baseline = loadBaseline();
    store.write(baseline);
    return baseline;
  }

  function addProperties(records) {
    if (!Array.isArray(records) || !records.every(record => record && typeof record === 'object' && typeof record.id === 'string' && record.id.trim())) {
      throw new TypeError('Property records must be an array of objects with IDs.');
    }
    const current = loadProperties();
    const ids = new Set(current.map(record => String(record.id)));
    const signatures = new Set(current.map(record =>
      [record.title, record.building, record.location, record.area, record.price].map(value => String(value || '').trim().toLowerCase()).join('|')
    ));
    const saved = [];
    const duplicates = [];
    for (const record of records) {
      const signature = [record.title, record.building, record.location, record.area, record.price]
        .map(value => String(value || '').trim().toLowerCase()).join('|');
      if (ids.has(String(record.id)) || signatures.has(signature)) {
        duplicates.push(record);
        continue;
      }
      ids.add(String(record.id));
      signatures.add(signature);
      saved.push(record);
    }
    if (saved.length) store.write(current.concat(saved));
    return { properties: current.concat(saved), savedProperties: saved, skippedDuplicates: duplicates };
  }

  function createProperty(record) {
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id.trim()) {
      throw new TypeError('A property object with a valid ID is required.');
    }
    const current = loadProperties();
    if (current.some(item => String(item.id) === String(record.id))) {
      throw new Error('A property with this ID already exists.');
    }
    const next = [record, ...current];
    store.write(next);
    return { property: record, count: next.length, created: true };
  }

  function updateProperty(record) {
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id.trim()) {
      throw new TypeError('A property object with a valid ID is required.');
    }
    const current = loadProperties();
    const index = current.findIndex(item => String(item.id) === String(record.id));
    if (index === -1) throw new Error('Property not found.');
    const next = current.slice();
    next[index] = record;
    store.write(next);
    return { property: record, count: next.length, created: false };
  }

  function deleteProperty(id) {
    const propertyId = String(id || '').trim();
    if (!propertyId) throw new TypeError('A property ID is required.');
    const current = loadProperties();
    const next = current.filter(item => String(item.id) !== propertyId);
    if (next.length === current.length) return { deleted: false, count: current.length };
    store.write(next);
    return { deleted: true, count: next.length };
  }

  function deleteProperties(ids) {
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 ||
        !ids.every(id => typeof id === 'string' && id.trim())) {
      throw new TypeError('A non-empty list of up to 500 property IDs is required.');
    }
    const uniqueIds = new Set(ids.map(id => id.trim()));
    if (uniqueIds.size !== ids.length) throw new TypeError('Duplicate property IDs are not allowed.');
    const current = loadProperties();
    const next = current.filter(item => !uniqueIds.has(String(item.id)));
    const deletedCount = current.length - next.length;
    if (deletedCount) store.write(next);
    return { deletedCount, count: next.length };
  }

  return Object.freeze({ loadProperties, addProperties, createProperty, updateProperty, deleteProperty, deleteProperties });
}

const defaultStore = createPropertyInventoryStore();
module.exports = {
  ...defaultStore,
  createPropertyInventoryStore,
  INVENTORY_PATH
};
