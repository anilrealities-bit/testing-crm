'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const WEB = path.join(ROOT, 'web');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return walk(full);
  return [full];
});

test('all first-party browser JavaScript files parse', () => {
  const files = walk(WEB).filter((file) => file.endsWith('.js'));
  assert.ok(files.length > 0, 'expected browser JavaScript files');
  for (const file of files) {
    new vm.Script(fs.readFileSync(file, 'utf8'), { filename: path.relative(ROOT, file) });
  }
});

test('all inline JavaScript blocks in the CRM page parse', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter((match) => !/\bsrc\s*=/.test(match[1] || '') && (match[2] || '').trim());
  assert.ok(scripts.length > 0, 'expected inline CRM scripts');
  scripts.forEach((match, index) => {
    new vm.Script(match[2], { filename: 'web/index.html:inline-script-' + (index + 1) });
  });
});

test('login and application entry points remain present', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert.match(html, /id="loginScreen"/, 'login screen container must remain');
  assert.match(html, /id="formEmployeeLogin"/, 'employee login form must remain');
  assert.match(html, /handleEmployeeLogin/, 'login handler binding must remain');
  assert.match(html, /id="appShell"/, 'main CRM shell must remain');
});

test('notification cards open their linked CRM record and whole-card taps activate', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert.match(html, /a\.leadId && typeof openLeadDetailsModal === 'function'/,
    'follow-up and site-visit notifications must open their linked lead');
  assert.match(html, /l\.id && typeof openLeadDetailsModal === 'function'/,
    'new-lead notifications must open the individual lead');
  assert.match(html, /const openButton = row\.querySelector\('\[data-notification-open\]'\)/,
    'tapping the notification card outside its inner button must activate it');
  assert.match(html, /notificationEngine|enableBnrPhoneNotifications/,
    'notification enable flow must remain present');
});

test('notification card swipe dismisses local and central cards without pointer capture', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert.match(html, /Math\.abs\(dx\) > 48 && Math\.abs\(dx\) > Math\.abs\(dy\) \* 1\.2/,
    'horizontal swipe should use a practical movement threshold');
  assert.match(html, /notificationId\.startsWith\('central:'\)[\s\S]*?dismissBnrCentralNotification/,
    'central notifications must use the persisted CLOSED action');
  assert.match(html, /dismissBnrNotification\(notificationId, row\)/,
    'local activity notifications must retain local dismissal');
  const swipeHandler = html.slice(html.indexOf("row.addEventListener('pointerdown'"), html.indexOf("row.addEventListener('pointerup'"));
  assert.ok(swipeHandler.includes('button:not(.bnr-notif-item-main)'),
    'the main notification card button must remain swipe-trackable');
  assert.doesNotMatch(html.slice(html.indexOf("panel.querySelectorAll('.bnr-notif-item')"), html.indexOf('function dismissBnrNotification')),
    /setPointerCapture/,
    'notification swipe must not capture pointers and interfere with iOS touch scrolling');
});


test('approved lead dossier redesign removes activity panel and exposes notes workflow', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const start = html.indexOf('id="modalLeadDetails"');
  const end = html.indexOf('<!-- MODAL 7: ONE-TAP RESCHEDULE ACTIVITY MODAL -->', start);
  const dossier = html.slice(start, end);
  assert.ok(start >= 0 && end > start, 'lead details modal should exist');
  assert.doesNotMatch(dossier, /Activity Timeline|Recent Activity|dossierActivity/);
  assert.ok(dossier.includes('dossierNotesList'));
  assert.ok(dossier.includes('openDossierNoteEditor'));
  assert.ok(html.includes('showDossierNoteRemark'));
  assert.ok(html.includes('saveDossierLeadPatch'));
  assert.ok(html.includes('dossierPrioritySelect'));
});

test('lead assignment dossier shows Assign or Reassign without Unassign control', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const start = html.indexOf('function leadAssignmentControl');
  const end = html.indexOf('async function saveLeadAssignment', start);
  const control = html.slice(start, end);
  assert.ok(control.includes("(hasAssignment?'Reassign':'Assign')"));
  assert.ok(!control.includes('bnr-lead-unassign-btn') && !control.includes('>Unassign<'));
});

test('canonical lead patch allows priority while preserving version checks', () => {
  const api = fs.readFileSync(path.join(__dirname, '..', 'web', 'canonical_lead_api.js'), 'utf8');
  assert.ok(api.includes("'remarks', 'priority'"));
  assert.ok(api.includes('expectedVersion'));
  assert.ok(api.includes('version: expectedVersion + 1'));
});



test('Inventory property dossier accordion responds to capture-phase iPhone taps and keeps sections independent', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const markupStart = html.indexOf('id="bnrInventoryAccordionList"');
  const handlerStart = html.indexOf('function toggleInventoryDetailsSection');
  const handlerEnd = html.indexOf('// Property Details Popup', handlerStart);
  assert.ok(markupStart >= 0 && handlerStart > markupStart && handlerEnd > handlerStart,
    'Inventory dossier accordion markup and handlers must exist');

  const markup = html.slice(markupStart, handlerStart);
  const controls = [...markup.matchAll(/aria-controls="([^"]+)"/g)].map(match => match[1]);
  assert.equal(controls.length, 6, 'all six property detail sections must have independent triggers');
  assert.equal(new Set(controls).size, 6, 'each section must control a unique information panel');
  for (const panelId of controls) {
    assert.ok(markup.includes('id="' + panelId + '"'), 'accordion panel must exist: ' + panelId);
  }

  const handlers = html.slice(handlerStart, handlerEnd);
  assert.match(handlers, /root\.addEventListener\('pointerup'[\s\S]*?\}, true\)/,
    'pointer-capable browsers must handle physical taps in capture phase');
  assert.match(handlers, /root\.addEventListener\('touchend'[\s\S]*?passive: false[\s\S]*?\}/,
    'iOS standalone/WebKit must have a non-passive touchend fallback');
  assert.match(handlers, /root\.addEventListener\('click'[\s\S]*?lastPhysicalActivationAt/,
    'native click must remain a fallback while duplicate physical activations are suppressed');
  assert.match(handlers, /panel\.hidden = !nextExpanded/,
    'each tap must independently show or hide its controlled panel');
  assert.doesNotMatch(handlers, /querySelectorAll\(['"]\.bnr-dossier-accordion-trigger/,
    'opening one section must not force-close other sections');
});

test('Inventory page retains the four category controls, all core actions, and Leads-aligned responsive styles', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const start = html.indexOf('id="viewInventory"');
  const end = html.indexOf('VIEW 4: PREMIUM TEAM', start);
  const inventory = html.slice(start, end > start ? end : start + 30000);
  assert.ok(start >= 0, 'Inventory view must remain present');
  assert.doesNotMatch(inventory, /South Mumbai Luxury Inventory|SOUTH MUMBAI LUXURY|inventory-section-badge|inv-heading-badge/);
  for (const id of ['catCard_commercial_lease','catCard_commercial_outright','catCard_residential_lease','catCard_residential_outright','btnAllInventory','invGlobalSearchInput','invSortSelect','propsBulkActionBar','inventoryListingsContainer']) {
    assert.ok(inventory.includes(id), 'Inventory control must remain: ' + id);
  }
  for (const handler of ['openBulkUploadModal()','openNewPropModal()','resetInventoryFilterToAll()','handleGlobalSearchInput(this.value)','handleInventorySortChange(this.value)','toggleSelectAllProps(this.checked)','openBulkDeletePropsModal()']) {
    assert.ok(inventory.includes(handler), 'Inventory handler must remain wired: ' + handler);
  }
  assert.ok(html.includes('id="bnr-inventory-leads-parity-v2"'), 'Inventory must load the final Leads-parity stylesheet');
  assert.ok(html.includes('#viewInventory .inv-global-search-container{'), 'Inventory search must use the Leads-style search shell');
  assert.ok(html.includes('#viewInventory .luxury-prop-card-horizontal{'), 'Property cards must have scoped Inventory styling');
  assert.ok(html.includes('#viewInventory .luxury-prop-content{'), 'Property content must prevent text overflow');
});
