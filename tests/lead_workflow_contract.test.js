'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'web', 'server.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `missing section start: ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, `missing section end: ${endMarker}`);
  return source.slice(start, end);
}

test('lead stage updates are authenticated and persisted as central lead actions', () => {
  const route = section(server, "if (pathname === '/api/lead-actions'", "// Central notification inbox");
  assert.match(route, /requireAuthenticatedSession\(req, res\)/);
  assert.match(route, /CONFIRM_LEAD_UPDATE/);
  assert.match(route, /dbRequest\('bnr_lead_actions', 'POST', '', stageAction\)/);
  assert.match(route, /activity_type: 'STAGE_UPDATE'/);
});

test('lead stage progression rejects same-stage and backward transitions', () => {
  const route = section(server, "if (pathname === '/api/lead-actions'", "// Central notification inbox");
  assert.match(route, /const stageOrder = \['NEW', 'CONTACTED', 'INTERESTED', 'NEGOTIATION', 'SITE_VISIT', 'CONVERTED'\]/);
  assert.match(route, /if \(requestedStageIndex <= currentStageIndex\)/);
  assert.match(route, /res\.writeHead\(409/);
});

test('reassignment persists ownership history and a NEW stage-reset lifecycle event', () => {
  const route = section(server, "if (pathname === '/api/leads/assignments'", "if (pathname === '/api/lead-actions'");
  assert.match(route, /dbRequest\('lead_assignments', 'PATCH'/);
  assert.match(route, /dbRequest\('lead_assignment_history', 'POST'/);
  assert.match(route, /activity_type: 'STAGE_RESET'/);
  assert.match(route, /activity_data: \{ previousStage, newStage: 'NEW'/);
});

test('site-visit scheduling creates a central SITE_VISIT action and scheduled reminders', () => {
  const route = section(server, "if (pathname === '/api/notifications/site-visit'", "if (pathname === '/api/notifications/push-key'");
  assert.match(route, /requireAuthenticatedSession\(req, res\)/);
  assert.match(route, /createLeadActionRecord\(/);
  assert.match(route, /activity_type: 'SITE_VISIT'/);
  assert.match(route, /createForRecipients\(/);
  assert.match(route, /scheduledAt: scheduledAt\.toISOString\(\)/);
});

test('site-visit client handler reports central scheduling failures instead of claiming reminders were scheduled', () => {
  const marker = "fetch('/api/notifications/site-visit'";
  const index = html.indexOf(marker);
  assert.notEqual(index, -1, 'site-visit client calls the central scheduling endpoint');
  const handler = html.slice(Math.max(0, index - 1800), index + 2600);
  assert.match(handler, /!scheduleResponse\.ok \|\| !scheduleResult\.ok/);
  assert.match(handler, /Reminder scheduling is temporarily unavailable/);
});
