'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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

test('site-visit reminder retry reuses the saved payload and records pending/scheduled state', () => {
  const start = html.indexOf('async function retrySiteVisitScheduling(activityId)');
  const end = html.indexOf('async function submitAddSiteVisit()', start);
  assert.notEqual(start, -1, 'site-visit reminder retry handler exists');
  assert.notEqual(end, -1, 'retry handler has a bounded end');
  const handler = html.slice(start, end);
  assert.match(handler, /activity\.siteVisitSchedulePayload/);
  assert.match(handler, /body: JSON\.stringify\(activity\.siteVisitSchedulePayload\)/);
  assert.match(handler, /activity\.reminderStatus = 'SCHEDULING'/);
  assert.match(handler, /activity\.reminderStatus = 'SCHEDULED'/);
  assert.match(handler, /activity\.reminderStatus = 'PENDING'/);
  assert.match(handler, /siteVisitRetryInFlight\.has/);
  assert.match(handler, /siteVisitRetryInFlight\.delete/);
  assert.match(handler, /activity\.siteVisitSchedulePayload = null/);
});

test('site-visit activity exposes a retry action only while reminder scheduling is pending', () => {
  assert.match(html, /a\.type === 'SITE_VISIT' && a\.reminderStatus === 'PENDING'/);
  assert.match(html, /retrySiteVisitScheduling\('\$\{a\.id\}'\)/);
});

test('site-visit repeat submissions reuse the same local activity and server lifecycle tuple', () => {
  const start = html.indexOf('async function submitAddSiteVisit()');
  const end = html.indexOf('// Lead Profile Dossier Logic', start);
  const handler = html.slice(start, end);
  assert.match(handler, /siteVisitSubmitInFlight/);
  assert.match(handler, /String\(item\.leadId\) === String\(lead\.id\)/);
  assert.match(handler, /String\(item\.agentId\) === String\(agent\.id\)/);
  assert.match(handler, /String\(item\.visitAt \|\| ''\) === visitAt/);
  assert.match(handler, /!item\.visitAt && String\(item\.time \|\| ''\) === String\(dt\)/);
  assert.match(handler, /STAGING_ACTIVITIES\.unshift\(siteVisitActivity\)/);
});

test('site-visit client scheduling failures remain visibly retryable', () => {
  const start = html.indexOf('async function retrySiteVisitScheduling(activityId)');
  const end = html.indexOf('async function submitAddSiteVisit()', start);
  const handler = html.slice(start, end);
  assert.match(handler, /!response\.ok \|\| !result\.ok/);
  assert.match(handler, /Visit is saved, but reminders are pending/i);
  assert.match(handler, /reminderError = String\(error\.message/);
});

test('site-visit recovery inline browser script parses without syntax errors', () => {
  const scriptBlocks = Array.from(html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi));
  const target = scriptBlocks.find(match => match[1].includes('async function retrySiteVisitScheduling(activityId)'));
  assert.ok(target, 'inline CRM application script containing site-visit recovery exists');
  assert.doesNotThrow(() => new vm.Script(target[1], { filename: 'web/index.html#site-visit-recovery' }));
});
