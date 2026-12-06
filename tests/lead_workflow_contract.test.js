'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'web', 'server.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');

function routeSection(source, startMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `missing route start: ${startMarker}`);
  const nextRoute = source.indexOf("\n    if (pathname ===", start + startMarker.length);
  return source.slice(start, nextRoute === -1 ? source.length : nextRoute);
}

test('lead stage updates are authenticated and persisted as central lead actions', () => {
  const route = routeSection(server, "if (pathname === '/api/lead-actions'");
  assert.match(route, /requireAuthenticatedSession\(req, res\)/);
  assert.match(route, /CONFIRM_LEAD_UPDATE/);
  assert.match(route, /dbRequest\('bnr_lead_actions', 'POST', '', stageAction\)/);
  assert.match(route, /activity_type: 'STAGE_UPDATE'/);
});

test('lead stage progression rejects same-stage and backward transitions', () => {
  const route = routeSection(server, "if (pathname === '/api/lead-actions'");
  assert.match(route, /const stageOrder = \['NEW', 'CONTACTED', 'INTERESTED', 'NEGOTIATION', 'SITE_VISIT', 'CONVERTED'\]/);
  assert.match(route, /if \(requestedStageIndex <= currentStageIndex\)/);
  assert.match(route, /res\.writeHead\(409/);
});

test('reassignment persists ownership history and a NEW stage-reset lifecycle event', () => {
  const route = routeSection(server, "if (pathname === '/api/leads/assignments'");
  assert.match(route, /dbRequest\('lead_assignments', 'PATCH'/);
  assert.match(route, /dbRequest\('lead_assignment_history', 'POST'/);
  assert.match(route, /activity_type: 'STAGE_RESET'/);
  assert.match(route, /activity_data: \{ previousStage, newStage: 'NEW'/);
});

test('site-visit scheduling creates a central SITE_VISIT action and scheduled reminders', () => {
  const route = routeSection(server, "if (pathname === '/api/notifications/site-visit'");
  assert.match(route, /requireAuthenticatedSession\(req, res\)/);
  assert.match(route, /createLeadActionRecord\(/);
  assert.match(route, /activity_type: 'SITE_VISIT'/);
  assert.match(route, /createForRecipients\(/);
  assert.match(route, /scheduledAt: scheduledAt\.toISOString\(\)/);
});

test('site-visit scheduling uses a deterministic lifecycle key for safe retries', () => {
  const route = routeSection(server, "if (pathname === '/api/notifications/site-visit'");
  assert.match(route, /const leadId = String\(payload\.leadId \|\| ''\)\.trim\(\)/);
  assert.match(route, /if \(!leadId \|\| !agentId \|\| !Number\.isFinite\(visitAt\.getTime\(\)\)/);
  assert.match(route, /createHash\('sha256'\)\.update\(\[leadId, agentId, visitAt\.toISOString\(\)\]\.join\('\|'\)\)/);
  assert.match(route, /const lifecycleId = 'visit_' \+ lifecycleDigest/);
  assert.match(route, /const actionId = 'la_' \+ lifecycleId/);
  assert.match(route, /eventKey: lifecycleId \+ '\.' \+ step\.key/);
  assert.doesNotMatch(route, /const lifecycleId = 'visit_' \+ crypto\.randomUUID\(\)/);
});

test('site-visit client confirms the lead stage centrally before local mutation', () => {
  const start = html.indexOf('async function submitAddSiteVisit()');
  const end = html.indexOf('// Lead Profile Dossier Logic', start);
  assert.notEqual(start, -1, 'site-visit submit handler exists');
  assert.notEqual(end, -1, 'site-visit submit handler has a bounded end');
  const handler = html.slice(start, end);
  const centralStageWrite = handler.indexOf("fetch('/api/lead-actions'");
  const localStageMutation = handler.indexOf("lead.status = 'SITE_VISIT'");
  assert.notEqual(centralStageWrite, -1, 'site-visit stage is written through the central lead-action API');
  assert.notEqual(localStageMutation, -1, 'local stage mutation remains available after confirmation');
  assert.ok(centralStageWrite < localStageMutation, 'central stage confirmation must happen before local mutation');
  assert.match(handler, /!stageResponse\.ok \|\| !stageResult\.ok \|\| !stageResult\.action/);
  assert.match(handler, /Site-visit lead stage could not be saved centrally/i);
});

test('site-visit client handler reports central scheduling failures instead of claiming reminders were scheduled', () => {
  const start = html.indexOf('async function submitAddSiteVisit()');
  const end = html.indexOf('// Lead Profile Dossier Logic', start);
  const handler = html.slice(start, end);
  assert.match(handler, /!scheduleResponse\.ok \|\| !scheduleResult\.ok/);
  assert.match(handler, /reminder scheduling is temporarily unavailable/i);
});
