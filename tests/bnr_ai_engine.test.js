'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseWhatsAppListing,
  parseWhatsAppListings,
  validatePropertyForSave,
  matchProperties,
  summarizeStaffActivity,
  buildAdminOverview
} = require('../web/bnr_ai_engine');

test('WhatsApp parser never fabricates missing listing details', () => {
  const result = parseWhatsAppListing('Office available\nLocation: Bandra West\nCarpet: 2,000 sq.ft\nRent: ₹ 4 lakh');
  assert.equal(result.fields.location, 'Bandra West');
  assert.equal(result.fields.area, '2,000 sq.ft');
  assert.equal(result.fields.price, '₹ 4 lakh');
  assert.equal(result.fields.category, 'COMMERCIAL');
  assert.equal(result.fields.transactionType, 'LEASE');
  assert.equal(result.fields.phone, null);
  assert.equal(result.needsReview, false);
  assert.ok(result.missingFields.includes('phone') === false);
});

test('empty WhatsApp input returns a reviewable empty result, not sample property data', () => {
  const result = parseWhatsAppListing('');
  assert.deepEqual(result.fields, {});
  assert.equal(result.needsReview, true);
  assert.equal(result.confidence, 0);
});

test('multiple WhatsApp listing blocks are parsed separately', () => {
  const results = parseWhatsAppListings('Office 1\nLocation: Worli\nArea: 1,000 sq.ft\nPrice: ₹ 2 Cr\n\n---\n\nOffice 2\nLocation: BKC\nArea: 2,000 sq.ft\nPrice: ₹ 4 Cr');
  assert.equal(results.length, 2);
  assert.equal(results[0].index, 1);
  assert.equal(results[1].fields.location, 'BKC');
});

test('property matching ranks grounded location and requirement matches', () => {
  const results = matchProperties({ location: 'Worli', category: 'COMMERCIAL', transactionType: 'LEASE', area: '2000 sq.ft' }, [
    { id: 'A', location: 'Worli', category: 'COMMERCIAL', transactionType: 'LEASE', area: '2,100 sq.ft' },
    { id: 'B', location: 'Bandra', category: 'RESIDENTIAL', transactionType: 'OUTRIGHT', area: '2,000 sq.ft' }
  ]);
  assert.equal(results[0].property.id, 'A');
  assert.ok(results[0].score > results[1].score || results.length === 1);
});

test('staff activity summary groups activity by staff and status', () => {
  const result = summarizeStaffActivity([
    { agentId: 'A1', agentName: 'Asha', type: 'CALL', status: 'COMPLETED' },
    { agentId: 'A1', agentName: 'Asha', type: 'FOLLOW_UP', status: 'PENDING' },
    { agentId: 'B1', agentName: 'Ravi', type: 'MEETING', status: 'DONE' }
  ]);
  assert.equal(result[0].staffId, 'A1');
  assert.equal(result[0].totalActivities, 2);
  assert.equal(result[0].calls, 1);
  assert.equal(result[0].pending, 1);
  assert.equal(result[1].meetings, 1);
});

test('admin overview returns counts without changing source arrays', () => {
  const properties = [{ category: 'COMMERCIAL' }, { category: 'RESIDENTIAL' }];
  const result = buildAdminOverview({
    properties,
    leads: [{ status: 'NEW' }, { status: 'CLOSED' }],
    activities: [{ agentId: 'A1' }, { agentId: 'A1' }],
    staff: [{ status: 'ACTIVE' }, { status: 'INACTIVE' }]
  });
  assert.deepEqual(result.inventory, { total: 2, commercial: 1, residential: 1 });
  assert.deepEqual(result.leads, { total: 2, pending: 1 });
  assert.deepEqual(result.activity, { total: 2, staffWithActivity: 1 });
  assert.deepEqual(result.staff, { total: 2, active: 1 });
  assert.equal(properties.length, 2);
});

test('property matching compares lakh and crore budgets on the same scale', () => {
  const results = matchProperties({ price: '₹ 50 lakh' }, [
    { id: 'within', price: '₹ 40 lakh' },
    { id: 'outside', price: '₹ 2 Cr' }
  ]);
  assert.equal(results.length, 1);
  assert.equal(results[0].property.id, 'within');
});


test('save validation blocks incomplete imports without inventing missing fields', () => {
  const result = validatePropertyForSave({
    title: 'Office in BKC',
    location: 'BKC',
    area: '2,000 sq.ft',
    price: '₹ 4 lakh',
    category: 'COMMERCIAL'
  });
  assert.equal(result.valid, false);
  assert.deepEqual(result.missingFields, ['transactionType']);
});

test('save validation accepts complete property details and leaves optional owner fields optional', () => {
  const result = validatePropertyForSave({
    title: 'Office in BKC',
    location: 'BKC',
    area: '2,000 sq.ft',
    price: '₹ 4 lakh',
    category: 'COMMERCIAL',
    transactionType: 'LEASE',
    ownerName: '',
    ownerPhone: ''
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.missingFields, []);
});
