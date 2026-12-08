'use strict';

const CORE_FIELDS = {
  clientName: 'client_name',
  phone: 'phone',
  email: 'email',
  req: 'requirement',
  budget: 'budget',
  location: 'location',
  source: 'lead_source'
};
const EDITABLE_FIELDS = new Set(['clientName', 'phone', 'email', 'req', 'budget', 'location', 'source', 'carpetArea', 'carpetSize', 'image', 'remarks', 'priority']);

function roleOf(session) {
  return String(session.role || session.user?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}
function actorOf(session) {
  return {
    id: String(session.agentId || session.user?.id || '').trim(),
    name: String(session.agentName || session.user?.name || 'Team member').trim(),
    role: roleOf(session)
  };
}
function projectRow(row) {
  const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? row.data : {};
  return {
    ...data,
    id: row.id,
    clientName: row.client_name || data.clientName || '',
    phone: row.phone || data.phone || '',
    email: row.email || data.email || '',
    req: row.requirement || data.req || '',
    budget: row.budget || data.budget || '',
    location: row.location || data.location || '',
    source: row.lead_source || data.source || '',
    status: row.status || data.status || 'NEW',
    agentId: row.legacy_agent_id || data.agentId || '',
    agentName: row.legacy_agent_name || data.agentName || '',
    version: Number(row.version || 1)
  };
}
function hasDuplicateAssignment(rows) {
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = String(row?.lead_id || '').trim();
    if (!id) continue;
    if (seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}
function coreFromLead(lead) {
  return {
    client_name: String(lead.clientName || '').trim(),
    phone: String(lead.phone || '').trim(),
    email: String(lead.email || '').trim(),
    requirement: String(lead.req || '').trim(),
    budget: String(lead.budget || '').trim(),
    location: String(lead.location || '').trim(),
    lead_source: String(lead.source || '').trim(),
    status: String(lead.status || 'NEW').trim().toUpperCase(),
    legacy_agent_id: String(lead.agentId || '').trim(),
    legacy_agent_name: String(lead.agentName || '').trim()
  };
}
function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}
function createCanonicalLeadApi({ env = process.env, fetchImpl = fetch } = {}) {
  async function db(table, method, query = '', body, prefer = 'return=representation') {
    const base = String(env.SUPABASE_URL || '').trim().replace(/\/$/, '');
    const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!base || !key) {
      const error = new Error('Canonical lead storage is not configured.');
      error.status = 503;
      throw error;
    }
    const response = await fetchImpl(base + '/rest/v1/' + table + query, {
      method,
      headers: { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json',
        'Content-Type': 'application/json', Prefer: prefer },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const raw = await response.text();
    if (!response.ok) {
      const error = new Error(raw.slice(0, 240) || 'Canonical lead storage is unavailable.');
      error.status = response.status === 404 || response.status === 400 ? 503 : 502;
      throw error;
    }
    return raw ? JSON.parse(raw) : [];
  }
  async function handle(req, res, session, pathname, headers = {}) {
    const actor = actorOf(session);
    if (!actor.id || !['ADMIN','ROOT_ADMIN','MANAGER','STAFF','SALES_AGENT','AGENT','ASSOCIATE'].includes(actor.role)) {
      return json(res, 403, { ok: false, error: 'Your account cannot access canonical leads.' });
    }
    try {
      if (req.method === 'GET' && pathname === '/api/leads') {
        const [rows, assignments, tombstones] = await Promise.all([
          db('bnr_leads', 'GET', '?select=*&order=updated_at.desc&limit=1000'),
          db('lead_assignments', 'GET', '?select=lead_id,assignee_id,assignee_name&limit=5000'),
          db('bnr_deleted_record_tombstones', 'GET', '?select=record_id&record_type=eq.lead&limit=5000')
        ]);
        if (hasDuplicateAssignment(assignments)) {
          return json(res, 409, { ok: false, error: 'Lead assignments need administrator reconciliation before this list can be read.' });
        }
        const assignmentMap = new Map(assignments.map(x => [String(x.lead_id), x]));
        const deleted = new Set(tombstones.map(x => String(x.record_id)));
        const management = ['ADMIN','ROOT_ADMIN','MANAGER'].includes(actor.role);
        const leads = rows.filter(row => {
          if (deleted.has(String(row.id))) return false;
          const assignment = assignmentMap.get(String(row.id));
          const ownerId = assignment ? String(assignment.assignee_id || '') : String(row.legacy_agent_id || '');
          return management || ownerId === actor.id;
        }).map(projectRow);
        return json(res, 200, { ok: true, leads });
      }
      const detailMatch = pathname.match(/^\/api\/leads\/([^/]+)$/);
      if (req.method === 'GET' && detailMatch) {
        const id = detailMatch[1];
        const rows = await db('bnr_leads', 'GET', '?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1');
        if (!rows.length) return json(res, 404, { ok: false, error: 'Lead not found.' });
        const [assignments, tombstones] = await Promise.all([
          db('lead_assignments', 'GET', '?select=assignee_id&lead_id=eq.' + encodeURIComponent(id) + '&limit=1'),
          db('bnr_deleted_record_tombstones', 'GET', '?select=record_id&record_type=eq.lead&record_id=eq.' + encodeURIComponent(id) + '&limit=1')
        ]);
        if (assignments.length > 1) return json(res, 409, { ok: false, error: 'This lead has conflicting assignment records and needs administrator reconciliation.' });
        const assignment = assignments[0];
        const ownerId = assignment ? String(assignment.assignee_id || '') : String(rows[0].legacy_agent_id || '');
        if (tombstones.length) return json(res, 404, { ok: false, error: 'Lead not found.' });
        if (!['ADMIN','ROOT_ADMIN','MANAGER'].includes(actor.role) && ownerId !== actor.id) {
          return json(res, 403, { ok: false, error: 'This lead is not assigned to your account.' });
        }
        return json(res, 200, { ok: true, lead: projectRow(rows[0]) });
      }
      if (req.method === 'POST' && pathname === '/api/leads') {
        const payload = req.body && typeof req.body === 'object' ? req.body : {};
        const lead = payload.lead && typeof payload.lead === 'object' ? payload.lead : payload;
        const name = String(lead.clientName || '').trim();
        if (!name) return json(res, 400, { ok: false, error: 'Client name is required.' });
        const idempotency = String(headers['idempotency-key'] || lead.id || '').trim();
        if (!idempotency) return json(res, 400, { ok: false, error: 'A stable lead ID or Idempotency-Key is required.' });
        const id = idempotency.slice(0, 180);
        const canAssignOnCreate = ['ADMIN', 'ROOT_ADMIN', 'MANAGER'].includes(actor.role);
        const full = {
          ...lead,
          id,
          clientName: name,
          status: String(lead.status || 'NEW').toUpperCase(),
          agentId: canAssignOnCreate ? String(lead.agentId || '').trim() : actor.id,
          agentName: canAssignOnCreate ? String(lead.agentName || '').trim() : actor.name
        };
        const core = coreFromLead(full);
        const tombstones = await db('bnr_deleted_record_tombstones', 'GET',
          '?select=record_id&record_type=eq.lead&record_id=eq.' + encodeURIComponent(id) + '&limit=1');
        if (tombstones.length) return json(res, 409, { ok: false, error: 'This lead ID is protected by a deletion record.' });
        const existing = await db('bnr_leads', 'GET', '?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1');
        const authorizeReuse = async (row) => {
          const [assignments, deleted] = await Promise.all([
            db('lead_assignments', 'GET', '?select=assignee_id&lead_id=eq.' + encodeURIComponent(id) + '&limit=1'),
            db('bnr_deleted_record_tombstones', 'GET',
              '?select=record_id&record_type=eq.lead&record_id=eq.' + encodeURIComponent(id) + '&limit=1')
          ]);
          if (deleted.length) return json(res, 404, { ok: false, error: 'Lead not found.' });
          if (assignments.length > 1) return json(res, 409, { ok: false, error: 'This lead has conflicting assignment records and needs administrator reconciliation.' });
          const assignment = assignments[0];
          const ownerId = assignment ? String(assignment.assignee_id || '') : String(row.legacy_agent_id || '');
          if (!['ADMIN', 'ROOT_ADMIN', 'MANAGER'].includes(actor.role) && ownerId !== actor.id) {
            return json(res, 403, { ok: false, error: 'This lead is not assigned to your account.' });
          }
          return json(res, 200, { ok: true, lead: projectRow(row), reused: true });
        };
        if (existing.length) return await authorizeReuse(existing[0]);
        const inserted = await db('bnr_leads', 'POST', '', {
          id, ...core, data: full, created_by: actor.id, updated_by: actor.id, version: 1
        }, 'return=representation,resolution=ignore-duplicates');
        if (inserted.length) return json(res, 201, { ok: true, lead: projectRow(inserted[0]), reused: false });
        const retryRead = await db('bnr_leads', 'GET', '?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1');
        if (retryRead.length) return await authorizeReuse(retryRead[0]);
        return json(res, 503, { ok: false, error: 'Lead creation could not be confirmed. Retry using the same ID.' });
      }
      if (req.method === 'PATCH' && detailMatch) {
        const id = detailMatch[1];
        const payload = req.body && typeof req.body === 'object' ? req.body : {};
        const expectedVersion = Number(payload.version);
        if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
          return json(res, 400, { ok: false, error: 'A valid current lead version is required.' });
        }
        const currentRows = await db('bnr_leads', 'GET', '?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1');
        if (!currentRows.length) return json(res, 404, { ok: false, error: 'Lead not found.' });
        const [assignments, tombstones] = await Promise.all([
          db('lead_assignments', 'GET', '?select=assignee_id&lead_id=eq.' + encodeURIComponent(id) + '&limit=1'),
          db('bnr_deleted_record_tombstones', 'GET', '?select=record_id&record_type=eq.lead&record_id=eq.' + encodeURIComponent(id) + '&limit=1')
        ]);
        if (assignments.length > 1) return json(res, 409, { ok: false, error: 'This lead has conflicting assignment records and needs administrator reconciliation.' });
        const assignment = assignments[0];
        const ownerId = assignment ? String(assignment.assignee_id || '') : String(currentRows[0].legacy_agent_id || '');
        if (tombstones.length) return json(res, 404, { ok: false, error: 'Lead not found.' });
        if (!['ADMIN','ROOT_ADMIN','MANAGER'].includes(actor.role) && ownerId !== actor.id) {
          return json(res, 403, { ok: false, error: 'This lead is not assigned to your account.' });
        }
        const current = projectRow(currentRows[0]);
        const patch = payload.patch && typeof payload.patch === 'object' ? payload.patch : {};
        const next = { ...current };
        for (const [key, value] of Object.entries(patch)) {
          if (!EDITABLE_FIELDS.has(key)) return json(res, 400, { ok: false, error: 'Unsupported lead field: ' + key });
          next[key] = value;
        }
        if (!String(next.clientName || '').trim()) return json(res, 400, { ok: false, error: 'Client name is required.' });
        const updated = await db('bnr_leads', 'PATCH',
          '?id=eq.' + encodeURIComponent(id) + '&version=eq.' + expectedVersion,
          { ...coreFromLead(next), data: next, updated_by: actor.id, updated_at: new Date().toISOString(), version: expectedVersion + 1 });
        if (!updated.length) return json(res, 409, { ok: false, error: 'This lead changed elsewhere. Reload before saving.', conflict: true });
        return json(res, 200, { ok: true, lead: projectRow(updated[0]) });
      }
      return json(res, 405, { ok: false, error: 'Method not allowed.' });
    } catch (error) {
      const status = Number(error.status) || 503;
      console.warn('Canonical lead API unavailable:', error.message);
      return json(res, status, { ok: false, error: status === 503 ? 'Canonical lead storage is not ready. Existing CRM lead data remains unchanged.' : 'Canonical lead request failed.' });
    }
  }
  return { handle };
}
module.exports = { createCanonicalLeadApi, projectRow, coreFromLead };
