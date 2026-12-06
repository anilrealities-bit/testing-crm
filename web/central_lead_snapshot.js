'use strict';

const CENTRAL_TABLES = Object.freeze({
  assignments: { name: 'lead_assignments', select: 'lead_id,manager_id,assignee_id,assignee_name,assignee_role,updated_at' },
  actions: { name: 'bnr_lead_actions', select: 'lead_id,activity_type,activity_data,created_at,updated_at' },
  tombstones: { name: 'bnr_deleted_record_tombstones', select: 'record_type,record_id,deleted_at' }
});
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

function createCentralLeadSnapshotLoader({ env = process.env, fetchImpl = fetch } = {}) {
  async function readTable(table, select) {
    const base = String(env.SUPABASE_URL || '').trim().replace(/\/$/, '');
    const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!base || !key) {
      const error = new Error('Central reconciliation source is not configured.');
      error.status = 503;
      throw error;
    }
    const rows = [];
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const start = page * PAGE_SIZE;
      const end = start + PAGE_SIZE - 1;
      const url = new URL('/rest/v1/' + table, base);
      url.searchParams.set('select', select);
      url.searchParams.set('order', table === 'lead_assignments' ? 'lead_id.asc' : (table === 'bnr_deleted_record_tombstones' ? 'deleted_at.asc' : 'created_at.asc'));
      const response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: {
          apikey: key,
          Authorization: 'Bearer ' + key,
          Accept: 'application/json',
          'Range-Unit': 'items',
          Range: start + '-' + end
        }
      });
      if (!response.ok) {
        const error = new Error('A central reconciliation source could not be read.');
        error.status = 503;
        throw error;
      }
      const batch = await response.json();
      if (!Array.isArray(batch)) {
        const error = new Error('A central reconciliation source returned an invalid response.');
        error.status = 503;
        throw error;
      }
      rows.push(...batch);
      if (batch.length < PAGE_SIZE) return rows;
    }
    const error = new Error('Central reconciliation source exceeded the safe page limit.');
    error.status = 503;
    throw error;
  }

  return async function loadCentralSnapshot() {
    const [assignments, actions, tombstones] = await Promise.all([
      readTable(CENTRAL_TABLES.assignments.name, CENTRAL_TABLES.assignments.select),
      readTable(CENTRAL_TABLES.actions.name, CENTRAL_TABLES.actions.select),
      readTable(CENTRAL_TABLES.tombstones.name, CENTRAL_TABLES.tombstones.select)
    ]);
    return {
      assignments,
      actions,
      tombstones,
      sourceCounts: {
        assignments: assignments.length,
        stageActions: actions.filter(row => ['STAGE_UPDATE', 'STAGE_RESET'].includes(String(row.activity_type || '').toUpperCase())).length,
        tombstones: tombstones.filter(row => String(row.record_type || '').toLowerCase() === 'lead').length,
        canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED'
      }
    };
  };
}

module.exports = { createCentralLeadSnapshotLoader, CENTRAL_TABLES, PAGE_SIZE, MAX_PAGES };
