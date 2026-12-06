'use strict';

function isoRange(rows, fields) {
  const values = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    for (const field of fields) {
      const parsed = Date.parse(row?.[field] || '');
      if (Number.isFinite(parsed) && parsed > 0) values.push(parsed);
    }
  }
  if (!values.length) return { earliest: null, latest: null };
  return {
    earliest: new Date(Math.min(...values)).toISOString(),
    latest: new Date(Math.max(...values)).toISOString()
  };
}

/**
 * Builds a metadata-only dry-run artifact. Never copies lead payloads,
 * client names, phone numbers, email addresses, notes or raw conflict messages.
 */
function buildSafeLeadReconciliationReport({ preview, snapshot = {}, central = {}, generatedAt = new Date().toISOString() } = {}) {
  const records = Array.isArray(preview?.records) ? preview.records : [];
  const conflicts = Array.isArray(preview?.conflicts) ? preview.conflicts : [];
  const centralAssignments = Array.isArray(central.assignments) ? central.assignments : [];
  const centralActions = Array.isArray(central.actions) ? central.actions : [];
  const centralTombstones = Array.isArray(central.tombstones) ? central.tombstones : [];
  const localTombstones = Array.isArray(snapshot.tombstones) ? snapshot.tombstones : [];

  return {
    reportType: 'BNR_LEAD_RECONCILIATION_DRY_RUN',
    schemaVersion: 1,
    generatedAt,
    readOnly: true,
    privacy: {
      detailLevel: 'METADATA_ONLY',
      includesClientNames: false,
      includesPhoneNumbers: false,
      includesEmailAddresses: false,
      includesRawLeadPayloads: false,
      includesRawConflictMessages: false
    },
    sources: {
      baselineLeads: { count: Array.isArray(snapshot.baselineLeads) ? snapshot.baselineLeads.length : 0, timestamps: isoRange(snapshot.baselineLeads, ['created_at', 'createdAt', 'updated_at', 'updatedAt']) },
      localLeads: { count: Array.isArray(snapshot.localLeads) ? snapshot.localLeads.length : 0, timestamps: isoRange(snapshot.localLeads, ['created_at', 'createdAt', 'updated_at', 'updatedAt']) },
      localLeadTombstones: { count: localTombstones.length },
      centralAssignments: {
        count: centralAssignments.length,
        updatedAt: isoRange(centralAssignments, ['updated_at'])
      },
      centralStageActions: {
        count: centralActions.filter(row => ['STAGE_UPDATE', 'STAGE_RESET'].includes(String(row?.activity_type || '').toUpperCase())).length,
        createdAt: isoRange(centralActions.filter(row => ['STAGE_UPDATE', 'STAGE_RESET'].includes(String(row?.activity_type || '').toUpperCase())), ['created_at'])
      },
      centralLeadTombstones: {
        count: centralTombstones.filter(row => String(row?.record_type || '').toLowerCase() === 'lead').length,
        deletedAt: isoRange(centralTombstones.filter(row => String(row?.record_type || '').toLowerCase() === 'lead'), ['deleted_at'])
      },
      canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED'
    },
    summary: { ...(preview?.summary || {}) },
    records: records.map(row => ({
      id: String(row?.id || ''),
      decision: String(row?.decision || ''),
      ready: row?.ready === true,
      source: String(row?.source || ''),
      version: Number.isFinite(Number(row?.version)) ? Number(row.version) : 0,
      conflictCodes: Array.isArray(row?.conflictCodes) ? row.conflictCodes.map(code => String(code)) : []
    })),
    conflicts: conflicts.map(item => ({
      code: String(item?.code || 'UNKNOWN_CONFLICT'),
      ...(item?.id ? { id: String(item.id) } : {}),
      ...(item?.source ? { source: String(item.source) } : {}),
      ...(Array.isArray(item?.fields) ? { fields: item.fields.map(field => String(field)) } : {})
    }))
  };
}

module.exports = { buildSafeLeadReconciliationReport, isoRange };
