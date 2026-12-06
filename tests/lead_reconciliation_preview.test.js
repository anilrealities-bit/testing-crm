'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLeadReconciliationPreview } = require('../web/lead_reconciliation_preview');

test('preview merges exact baseline IDs with local fields and preserves custom payloads', () => {
  const baseline = [{ id: 'L1', clientName: 'Baseline', status: 'NEW', agentId: 'A1' }];
  const local = [
    { id: 'L1', clientName: 'Updated', phone: '111', customField: { keep: true }, status: 'CONTACTED' },
    { id: 'CUSTOM-1', clientName: 'Custom', req: 'Office', unknown: 'preserve' }
  ];
  const preview = buildLeadReconciliationPreview({ baselineLeads: baseline, localLeads: local });
  assert.equal(preview.readOnly, true);
  assert.equal(preview.blocked, false);
  const merged = preview.records.find(x => x.id === 'L1').proposedLead;
  assert.equal(merged.clientName, 'Updated');
  assert.equal(merged.phone, '111');
  assert.deepEqual(merged.customField, { keep: true });
  assert.equal(preview.records.find(x => x.id === 'CUSTOM-1').proposedLead.unknown, 'preserve');
});

test('tombstones suppress records and the preview does not mutate input arrays', () => {
  const local = [{ id: 'L1', clientName: 'Deleted', status: 'NEW' }];
  const before = JSON.stringify(local);
  const preview = buildLeadReconciliationPreview({
    localLeads: local,
    tombstones: [{ record_type: 'lead', record_id: 'L1' }]
  });
  assert.equal(preview.records[0].decision, 'SUPPRESS_TOMBSTONED');
  assert.equal(preview.summary.tombstonedCount, 1);
  assert.equal(JSON.stringify(local), before);
});

test('central assignment overrides legacy ownership including explicit unassignment', () => {
  const preview = buildLeadReconciliationPreview({
    localLeads: [
      { id: 'L1', clientName: 'Assigned', agentId: 'OLD', agentName: 'Old Owner', status: 'NEW' },
      { id: 'L2', clientName: 'Unassigned', agentId: 'OLD', agentName: 'Old Owner', status: 'NEW' }
    ],
    assignments: [
      { lead_id: 'L1', assignee_id: 'NEW', assignee_name: 'New Owner' },
      { lead_id: 'L2', assignee_id: null, assignee_name: null }
    ]
  });
  const assigned = preview.records.find(x => x.id === 'L1');
  const unassigned = preview.records.find(x => x.id === 'L2');
  assert.equal(assigned.assignedTo, 'NEW');
  assert.equal(assigned.assignmentSource, 'CENTRAL_ASSIGNMENT');
  assert.equal(unassigned.assignedTo, '');
  assert.equal(unassigned.assignmentSource, 'CENTRAL_ASSIGNMENT');
});

test('latest stage action wins unless canonical row has a newer update timestamp', () => {
  const preview = buildLeadReconciliationPreview({
    localLeads: [{ id: 'L1', clientName: 'Stage Test', status: 'NEW' }],
    canonicalLeads: [{ id: 'L1', client_name: 'Stage Test', status: 'CONTACTED', updated_at: '2026-12-07T10:00:00Z', data: { clientName: 'Stage Test', status: 'CONTACTED' }, version: 3 }],
    actions: [
      { lead_id: 'L1', activity_type: 'STAGE_UPDATE', activity_data: { newStage: 'INTERESTED' }, created_at: '2026-12-07T09:00:00Z' },
      { lead_id: 'L1', activity_type: 'STAGE_RESET', activity_data: { newStage: 'NEW' }, created_at: '2026-12-07T08:00:00Z' }
    ]
  });
  const record = preview.records[0];
  assert.equal(record.stage, 'CONTACTED');
  assert.equal(record.stageSource, 'CANONICAL_STATUS');
});

test('newer stage action is not misreported as canonical divergence', () => {
  const preview = buildLeadReconciliationPreview({
    localLeads: [{ id: 'L1', clientName: 'Action Wins', status: 'NEW' }],
    canonicalLeads: [{ id: 'L1', client_name: 'Action Wins', status: 'CONTACTED', data: { clientName: 'Action Wins', status: 'CONTACTED' }, updated_at: '2026-12-07T08:00:00Z', version: 2 }],
    actions: [{ lead_id: 'L1', activity_type: 'STAGE_UPDATE', activity_data: { newStage: 'INTERESTED' }, created_at: '2026-12-07T10:00:00Z' }]
  });
  assert.equal(preview.records[0].stage, 'INTERESTED');
  assert.equal(preview.conflicts.some(x => x.code === 'CANONICAL_DIVERGENCE'), false);
});

test('stage reset action is resolved as NEW when newer than legacy stage', () => {
  const preview = buildLeadReconciliationPreview({
    localLeads: [{ id: 'L1', clientName: 'Reset', status: 'NEGOTIATION' }],
    actions: [{ lead_id: 'L1', activity_type: 'STAGE_RESET', activity_data: { previousStage: 'NEGOTIATION', newStage: 'NEW' }, created_at: '2026-12-07T10:00:00Z' }]
  });
  assert.equal(preview.records[0].stage, 'NEW');
  assert.equal(preview.records[0].stageSource, 'STAGE_RESET');
});

test('preview reports duplicate IDs, missing names and unsupported stages as blocking conflicts', () => {
  const preview = buildLeadReconciliationPreview({
    baselineLeads: [{ id: 'L1', clientName: 'One' }, { id: 'L1', clientName: 'Duplicate' }],
    localLeads: [{ id: 'L2', status: 'NOT_A_STAGE' }]
  });
  const codes = preview.conflicts.map(x => x.code);
  assert.ok(codes.includes('DUPLICATE_ID'));
  assert.ok(codes.includes('MISSING_CLIENT_NAME'));
  assert.ok(codes.includes('UNKNOWN_STAGE'));
  assert.equal(preview.blocked, true);
});

test('orphan assignment, action and tombstone references are surfaced', () => {
  const preview = buildLeadReconciliationPreview({
    localLeads: [{ id: 'L1', clientName: 'Known', status: 'NEW' }],
    assignments: [{ lead_id: 'ORPHAN', assignee_id: 'A1' }],
    actions: [{ lead_id: 'ORPHAN', activity_type: 'STAGE_UPDATE', activity_data: { newStage: 'CONTACTED' } }],
    tombstones: [{ record_type: 'lead', record_id: 'GONE' }]
  });
  const codes = preview.conflicts.map(x => x.code);
  assert.ok(codes.includes('ORPHAN_REFERENCE'));
  assert.ok(codes.includes('ORPHAN_TOMBSTONE'));
});

test('legacy baseline assignment fallback is explicitly reported when its special override applies', () => {
  const preview = buildLeadReconciliationPreview({
    baselineLeads: [{ id: 'L1', clientName: 'Baseline', agentId: 'A1', agentName: 'Original', status: 'NEW' }],
    localLeads: [{ id: 'L1', clientName: 'Saved', agentId: 'A2', agentName: 'Changed', status: 'NEW' }]
  });
  assert.equal(preview.records[0].legacyOwnerReset, true);
  assert.equal(preview.records[0].assignedTo, 'A1');
});

test('preview reports divergence between a canonical record and the proposed legacy projection', () => {
  const preview = buildLeadReconciliationPreview({
    localLeads: [{ id: 'L1', clientName: 'Legacy Name', status: 'NEW' }],
    canonicalLeads: [{ id: 'L1', client_name: 'Canonical Name', status: 'NEW', data: { clientName: 'Canonical Name', status: 'NEW' }, updated_at: '2026-12-07T10:00:00Z', version: 1 }]
  });
  assert.ok(preview.conflicts.some(x => x.code === 'CANONICAL_DIVERGENCE'));
  assert.equal(preview.blocked, true);
});
