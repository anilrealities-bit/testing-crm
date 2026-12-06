'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const migrationPath = path.join(root, 'supabase/migrations/202612070001_bnr_canonical_lead_records.sql');
const designPath = path.join(root, 'docs/BNR_CANONICAL_LEAD_RECORD_DESIGN.md');
const migration = fs.readFileSync(migrationPath, 'utf8');
const design = fs.readFileSync(designPath, 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'web/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'web/server.js'), 'utf8');
const reconciliationRoute = fs.readFileSync(path.join(root, 'web/lead_reconciliation_route.js'), 'utf8');
const reconciliationReport = fs.readFileSync(path.join(root, 'web/lead_reconciliation_report.js'), 'utf8');

test('canonical lead migration creates a stable text ID and lossless JSONB payload', () => {
  assert.match(migration, /id text primary key/i);
  assert.match(migration, /data jsonb not null default '\{\}'::jsonb/i);
  assert.match(migration, /jsonb_typeof\(data\) = 'object'/i);
  assert.match(migration, /legacy_agent_id text/i);
  assert.match(migration, /legacy_agent_name text/i);
});

test('canonical lead migration indexes core pipeline and lookup fields without unique phone constraint', () => {
  assert.match(migration, /bnr_leads_status_updated_idx/i);
  assert.match(migration, /bnr_leads_legacy_agent_updated_idx/i);
  assert.match(migration, /bnr_leads_phone_idx/i);
  assert.doesNotMatch(migration, /unique\s*\(\s*phone\s*\)/i);
});

test('canonical lead table is protected by RLS and server-role-only grants', () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on table public\.bnr_leads from public, anon, authenticated/i);
  assert.match(migration, /grant select, insert, update, delete on table public\.bnr_leads to service_role/i);
});

test('staged migration is additive DDL only and does not move or delete existing records', () => {
  assert.match(migration, /create table if not exists public\.bnr_leads/i);
  assert.doesNotMatch(migration, /\b(insert\s+into|update\s+public\.|delete\s+from|drop\s+table|truncate)\b/i);
});

test('design preserves existing lead IDs, tombstones, assignments and unknown fields', () => {
  assert.match(design, /Preserve existing IDs verbatim/i);
  assert.match(design, /Existing tombstones win/i);
  assert.match(design, /Complete original lead object, including unknown\/custom\/imported fields/i);
  assert.match(design, /lead_assignments.*authoritative/i);
  assert.match(design, /Never deduplicate by phone\/name/i);
});

test('design documents current lead form fields and compatibility fallback', () => {
  for (const field of ['newLeadName', 'newLeadPhone', 'newLeadEmail', 'newLeadReqType', 'newLeadBudget', 'newLeadLocation', 'newLeadSource', 'newLeadStage', 'newLeadAgentSelect', 'newLeadReq']) {
    assert.ok(indexHtml.includes('id="' + field + '"'), 'current lead form field exists: ' + field);
  }
  assert.match(design, /legacy_agent_id/);
  assert.match(design, /legacy_agent_name/);
  assert.match(design, /unknown\/custom\/imported fields/i);
});

test('design keeps current manager-wide and associate-assigned visibility rules', () => {
  assert.match(server, /Managers can work across the complete lead directory/i);
  assert.match(server, /rows\.filter\(x => x\.assignee_id === actorId\)/);
  assert.match(design, /Admin and Manager can access the full lead directory/i);
  assert.match(design, /Associates see only leads assigned to their own ID/i);
});

test('canonical API is server-wired but remains isolated from the legacy client workflow', () => {
  assert.ok(design.includes('Canonical API: **PARTIALLY IMPLEMENTED**'));
  assert.match(server, /createCanonicalLeadApi/);
  assert.match(server, /createCentralLeadSnapshotLoader/);
  assert.ok(server.includes('canonicalLeadApi.handle'));
  assert.ok(server.includes("pathname !== '/api/leads/assignments'"));
  assert.equal(indexHtml.includes("fetch('/api/leads'"), false);
});

test('server source parses and reconciliation preview is admin-only and read-only', () => {
  assert.doesNotThrow(() => new vm.Script(server, { filename: 'web/server.js' }));
  const start = server.indexOf("if (pathname === '/api/leads/reconciliation-preview'");
  const end = server.indexOf('// Canonical lead API is isolated', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const route = server.slice(start, end);
  assert.match(route, /handleLeadReconciliationPreview\(req, res/);
  assert.match(route, /requireAdminSession,/);
  assert.match(route, /buildPreview: buildLeadReconciliationPreview/);
  assert.match(reconciliationRoute, /requireAdminSession\(req, res\)/);
  assert.match(reconciliationRoute, /buildPreview\(combinedSnapshot\)/);
  assert.doesNotMatch(reconciliationRoute, /fetch\(/);
  assert.match(server, /pathname !== '\/api\/leads\/reconciliation-preview'/);
});

test('Backup & Recovery exposes an explicit read-only local lead preview for Admins', () => {
  const start = indexHtml.indexOf('async function previewLocalLeadReconciliation()');
  const end = indexHtml.indexOf('function persistAllData()', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const handler = indexHtml.slice(start, end);
  assert.match(handler, /currentRole/);
  assert.match(handler, /admin.*root_admin/);
  assert.match(handler, /credentials: 'same-origin'/);
  assert.match(handler, /\/api\/leads\/reconciliation-preview/);
  assert.match(handler, /STAGING_LEADS/);
  assert.match(handler, /INITIAL_VERIFIED_LEADS/);
  assert.match(handler, /getDeletedIdsForKey\(STORAGE_KEY_DELETED_LEADS\)/);
  assert.doesNotMatch(handler, /localStorage\.setItem|persistAllData\(|method:\s*['\"](?:DELETE|PATCH)['\"]/);
  assert.ok(indexHtml.includes('PREVIEW LOCAL LEAD SNAPSHOT'));
});


test('Admin safe reconciliation report route and download UI are wired without exposing raw lead data', () => {
  assert.match(server, /pathname === '\/api\/leads\/reconciliation-report'/);
  assert.match(server, /buildSafeLeadReconciliationReport/);
  assert.match(server, /responseMode: 'report'/);
  assert.match(server, /pathname !== '\/api\/leads\/reconciliation-report'/);
  assert.match(reconciliationRoute, /Content-Disposition/);
  assert.match(reconciliationReport, /METADATA_ONLY/);
  assert.match(reconciliationReport, /includesClientNames: false/);
  assert.match(reconciliationReport, /includesPhoneNumbers: false/);
  assert.match(reconciliationReport, /includesEmailAddresses: false/);
  assert.doesNotMatch(reconciliationReport, /proposedLead|row\\.clientName|row\\.phone|row\\.email/);
  assert.match(indexHtml, /async function downloadLocalLeadReconciliationReport\(\)/);
  assert.match(indexHtml, /\/api\/leads\/reconciliation-report/);
  assert.match(indexHtml, /DOWNLOAD SAFE DRY-RUN REPORT/);
  assert.match(indexHtml, /no client names, phone numbers, email addresses or raw lead details/i);
  const start = indexHtml.indexOf('async function previewLocalLeadReconciliation()');
  const end = indexHtml.indexOf('function persistAllData()', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  assert.doesNotThrow(() => new vm.Script(indexHtml.slice(start, end), { filename: 'lead-reconciliation-browser-actions.js' }));
});
