'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const htmlPath = path.join(__dirname, '..', 'web', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const start = html.indexOf('function submitNewLead()');
const end = html.indexOf('\n    function clockInCurrentAgent()', start);

test('new lead initial activity references the exact ID assigned to the lead', () => {
  assert.notEqual(start, -1, 'submitNewLead handler exists');
  assert.notEqual(end, -1, 'submitNewLead handler has a closing boundary');
  const handler = html.slice(start, end);
  assert.match(handler, /const leadId = 'lead_' \+ Date\.now\(\);/);
  assert.match(handler, /const activityId = 'act_' \+ Date\.now\(\);/);
  assert.match(handler, /STAGING_LEADS\.unshift\(\{\s*id: leadId,/);
  assert.match(handler, /STAGING_ACTIVITIES\.unshift\(\{\s*id: activityId,/);
  assert.match(handler, /leadId: leadId,/);
  assert.match(handler, /email: email,/);
  assert.match(handler, /source: source(?:,|\\n)/);
  assert.doesNotMatch(handler, /leadId: 'lead_' \+ Date\.now\(\)/);
});
