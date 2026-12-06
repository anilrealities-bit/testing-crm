'use strict';

const VALID_STAGES = new Set(['NEW', 'CONTACTED', 'INTERESTED', 'NEGOTIATION', 'SITE_VISIT', 'CONVERTED']);
const STAGE_ACTIONS = new Set(['STAGE_UPDATE', 'STAGE_RESET']);

function list(value) {
  return Array.isArray(value) ? value : [];
}
function idOf(row) {
  return String(row?.id || '').trim();
}
function indexById(rows, source, conflicts) {
  const map = new Map();
  for (const row of list(rows)) {
    const id = idOf(row);
    if (!id) {
      conflicts.push({ code: 'MISSING_ID', source, message: source + ' contains a record without an ID.' });
      continue;
    }
    if (map.has(id)) {
      conflicts.push({ code: 'DUPLICATE_ID', source, id, message: source + ' contains the same ID more than once.' });
      continue;
    }
    map.set(id, row);
  }
  return map;
}
function recordType(value) {
  return String(value || '').trim().toLowerCase();
}
function stageOf(lead) {
  return String(lead?.status || 'NEW').trim().toUpperCase();
}
function actionStage(action) {
  const type = String(action.activity_type || '').trim().toUpperCase();
  if (type === 'STAGE_RESET') return 'NEW';
  const data = action.activity_data && typeof action.activity_data === 'object' ? action.activity_data : {};
  return String(data.newStage || data.new_stage || data.stage || '').trim().toUpperCase();
}
function timestamp(value) {
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}
function comparableCore(lead) {
  return {
    clientName: String(lead.clientName || lead.client_name || '').trim(),
    phone: String(lead.phone || '').trim(),
    email: String(lead.email || '').trim(),
    req: String(lead.req || lead.requirement || '').trim(),
    budget: String(lead.budget || '').trim(),
    location: String(lead.location || '').trim(),
    source: String(lead.source || lead.lead_source || '').trim(),
    status: stageOf(lead)
  };
}

/**
 * Pure, read-only preview. It never writes to a database or mutates source arrays.
 * The special legacy Priya/Sunil baseline-owner fallback is reproduced so the
 * preview reflects the current browser merge semantics exactly.
 */
function buildLeadReconciliationPreview(input = {}) {
  const conflicts = [];
  const baseline = indexById(input.baselineLeads, 'baseline', conflicts);
  const local = indexById(input.localLeads, 'local', conflicts);
  const canonical = indexById(input.canonicalLeads, 'canonical', conflicts);

  const assignments = new Map();
  for (const row of list(input.assignments)) {
    const id = String(row?.lead_id || '').trim();
    if (!id) {
      conflicts.push({ code: 'MISSING_ASSIGNMENT_LEAD_ID', source: 'assignments', message: 'An assignment row has no lead ID.' });
      continue;
    }
    if (assignments.has(id)) {
      conflicts.push({ code: 'DUPLICATE_ASSIGNMENT', id, message: 'More than one current assignment row exists for this lead.' });
      continue;
    }
    assignments.set(id, row);
  }

  const tombstones = new Set();
  for (const row of list(input.tombstones)) {
    if (recordType(row?.record_type) !== 'lead') continue;
    const id = String(row?.record_id || '').trim();
    if (!id) {
      conflicts.push({ code: 'MISSING_TOMBSTONE_ID', source: 'tombstones', message: 'A lead tombstone has no record ID.' });
      continue;
    }
    tombstones.add(id);
  }

  const actionsByLead = new Map();
  for (const action of list(input.actions)) {
    const leadId = String(action?.lead_id || '').trim();
    const type = String(action?.activity_type || '').trim().toUpperCase();
    if (!leadId || !STAGE_ACTIONS.has(type)) continue;
    if (!actionsByLead.has(leadId)) actionsByLead.set(leadId, []);
    actionsByLead.get(leadId).push(action);
  }

  const allIds = new Set([...baseline.keys(), ...local.keys(), ...canonical.keys()]);
  const orphan = (map, source) => {
    for (const id of map.keys()) if (!allIds.has(id)) {
      conflicts.push({ code: 'ORPHAN_REFERENCE', source, id, message: source + ' references a lead ID absent from all record sources.' });
    }
  };
  orphan(assignments, 'assignments');
  orphan(actionsByLead, 'actions');
  for (const id of tombstones) if (!allIds.has(id)) {
    conflicts.push({ code: 'ORPHAN_TOMBSTONE', source: 'tombstones', id, message: 'A lead tombstone has no matching record in the supplied source sets.' });
  }

  const hasPriyaOrSunilInSaved = list(input.localLeads).some(lead =>
    lead && (lead.agentId === 'BNR-MGR-002' || lead.agentId === 'BNR-STF-003'));
  const records = [];
  let tombstonedCount = 0;
  let canonicalDivergenceCount = 0;

  for (const id of allIds) {
    if (tombstones.has(id)) {
      tombstonedCount += 1;
      records.push({ id, decision: 'SUPPRESS_TOMBSTONED', ready: true });
      continue;
    }
    const base = baseline.get(id);
    const saved = local.get(id);
    const canonicalRow = canonical.get(id);
    const merged = base && saved
      ? { ...base, ...saved }
      : { ...(saved || base || canonicalRow?.data || canonicalRow || {}) };
    let legacyOwnerReset = false;
    if (base && saved && !hasPriyaOrSunilInSaved) {
      if (saved.agentId !== base.agentId || saved.agentName !== base.agentName) legacyOwnerReset = true;
      merged.agentId = base.agentId;
      merged.agentName = base.agentName;
    }

    const assignment = assignments.get(id);
    if (assignment) {
      merged.agentId = String(assignment.assignee_id || '');
      merged.agentName = String(assignment.assignee_name || '');
    }

    const actionRows = (actionsByLead.get(id) || []).slice().sort((a, b) =>
      timestamp(b.created_at) - timestamp(a.created_at));
    const latestAction = actionRows[0];
    const actionStageValue = latestAction ? actionStage(latestAction) : '';
    const canonicalStatus = canonicalRow
      ? String(canonicalRow.status || canonicalRow.data?.status || 'NEW').trim().toUpperCase()
      : '';
    const actionIsNewer = !!latestAction && (!canonicalRow || timestamp(latestAction.created_at) >= timestamp(canonicalRow.updated_at));
    const resolvedStage = actionIsNewer && actionStageValue ? actionStageValue : (canonicalStatus || actionStageValue || stageOf(merged));
    merged.status = resolvedStage;
    const rowConflicts = [];
    if (!String(merged.clientName || merged.client_name || '').trim()) {
      rowConflicts.push('MISSING_CLIENT_NAME');
      conflicts.push({ code: 'MISSING_CLIENT_NAME', id, message: 'Lead has no client name.' });
    }
    if (!VALID_STAGES.has(resolvedStage)) {
      rowConflicts.push('UNKNOWN_STAGE');
      conflicts.push({ code: 'UNKNOWN_STAGE', id, stage: resolvedStage, message: 'Lead has an unsupported stage.' });
    }
    if (canonicalRow) {
      const currentCore = comparableCore({ ...canonicalRow.data, ...canonicalRow });
      const proposedCore = comparableCore(merged);
      const changed = Object.keys(proposedCore).filter(key => proposedCore[key] !== currentCore[key] && !(key === 'status' && actionIsNewer));
      if (changed.length) {
        canonicalDivergenceCount += 1;
        rowConflicts.push('CANONICAL_DIVERGENCE');
        conflicts.push({ code: 'CANONICAL_DIVERGENCE', id, fields: changed, message: 'Canonical row differs from the proposed legacy-source projection.' });
      }
    }

    records.push({
      id,
      decision: 'KEEP',
      ready: rowConflicts.length === 0,
      source: base && saved ? 'BASELINE_PLUS_LOCAL' : (saved ? 'LOCAL_CUSTOM' : (base ? 'BASELINE' : 'CANONICAL_ONLY')),
      legacyOwnerReset,
      assignmentSource: assignment ? 'CENTRAL_ASSIGNMENT' : 'LEGACY_AGENT_FIELDS',
      assignedTo: String(merged.agentId || ''),
      stageSource: actionIsNewer && actionStageValue ? latestAction.activity_type : (canonicalRow ? 'CANONICAL_STATUS' : (latestAction ? latestAction.activity_type : 'LEGACY_STATUS')),
      stage: resolvedStage,
      version: Number(canonicalRow?.version || 0),
      conflictCodes: rowConflicts,
      proposedLead: merged
    });
  }

  const readyCount = records.filter(row => row.decision === 'KEEP' && row.ready).length;
  const blockedCount = records.filter(row => row.decision === 'KEEP' && !row.ready).length;
  return {
    readOnly: true,
    blocked: conflicts.length > 0,
    summary: {
      baselineCount: list(input.baselineLeads).length,
      localCount: list(input.localLeads).length,
      canonicalCount: list(input.canonicalLeads).length,
      uniqueIds: allIds.size,
      keepCount: records.filter(row => row.decision === 'KEEP').length,
      readyCount,
      blockedCount,
      tombstonedCount,
      conflictCount: conflicts.length,
      canonicalDivergenceCount
    },
    conflicts,
    records
  };
}

module.exports = { buildLeadReconciliationPreview, VALID_STAGES };
