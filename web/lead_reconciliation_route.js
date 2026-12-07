'use strict';

const DEFAULT_MAX_BYTES = 1024 * 1024;

function sendJson(res, status, payload) {
  if (res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

/**
 * Handles the Admin-only read-only reconciliation preview request.
 * Dependencies are injected so the route can be tested without importing the
 * live CRM server, authentication stores, or any database client.
 */
async function handleLeadReconciliationPreview(req, res, dependencies = {}) {
  const requireAdminSession = dependencies.requireAdminSession;
  const buildPreview = dependencies.buildPreview;
  const loadCentralSnapshot = dependencies.loadCentralSnapshot;
  const reportBuilder = dependencies.reportBuilder;
  const responseMode = dependencies.responseMode || 'preview';
  const maxBytes = Number.isFinite(dependencies.maxBytes) ? dependencies.maxBytes : DEFAULT_MAX_BYTES;

  if (typeof requireAdminSession !== 'function' || typeof buildPreview !== 'function' || (responseMode === 'report' && typeof reportBuilder !== 'function')) {
    sendJson(res, 500, { ok: false, error: 'Reconciliation preview is not configured.' });
    return;
  }

  let session;
  try {
    session = await requireAdminSession(req, res);
  } catch (error) {
    sendJson(res, 500, { ok: false, error: 'Could not verify administrator session.' });
    return;
  }
  if (!session) return;

  let body = '';
  let byteLength = 0;
  let tooLarge = false;
  let settled = false;

  req.on('data', chunk => {
    if (settled || tooLarge) return;
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    byteLength += buffer.length;
    if (byteLength > maxBytes) {
      tooLarge = true;
      settled = true;
      sendJson(res, 413, { ok: false, error: 'Reconciliation snapshot exceeds the request size limit.' });
      return;
    }
    body += buffer.toString('utf8');
  });

  req.on('end', async () => {
    if (settled || res.writableEnded) return;
    settled = true;
    try {
      const snapshot = JSON.parse(body || '{}');
      if (!Array.isArray(snapshot.baselineLeads) || !Array.isArray(snapshot.localLeads)) {
        sendJson(res, 400, { ok: false, error: 'baselineLeads and localLeads arrays are required.' });
        return;
      }
      let central = { assignments: [], actions: [], tombstones: [], sourceCounts: { assignments: 0, stageActions: 0, tombstones: 0, canonicalLeads: 'NOT_INCLUDED_TABLE_NOT_APPLIED' } };
      if (typeof loadCentralSnapshot === 'function') {
        try {
          central = await loadCentralSnapshot();
        } catch (error) {
          sendJson(res, Number(error?.status) || 503, { ok: false, error: 'Central reconciliation sources are unavailable. No partial preview was produced.' });
          return;
        }
      }
      const combinedSnapshot = {
        ...snapshot,
        // Canonical rows must come only from the trusted server-side loader.
        // The browser supplies legacy exports, never authoritative canonical data.
        canonicalLeads: Array.isArray(central.canonicalLeads) ? central.canonicalLeads : [],
        assignments: central.assignments,
        actions: central.actions,
        tombstones: [...(Array.isArray(snapshot.tombstones) ? snapshot.tombstones : []), ...(Array.isArray(central.tombstones) ? central.tombstones : [])]
      };
      const preview = buildPreview(combinedSnapshot);
      if (responseMode === 'report') {
        const report = reportBuilder({ preview, snapshot, central, generatedAt: new Date().toISOString() });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        if (!res.writableEnded) {
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': 'attachment; filename="bnr-lead-reconciliation-dry-run-' + stamp + '.json"',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
          });
          res.end(JSON.stringify(report, null, 2));
        }
        return;
      }
      sendJson(res, 200, { ok: true, preview, sourceCounts: central.sourceCounts });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: 'Invalid reconciliation snapshot.' });
    }
  });

  req.on('error', () => {
    if (settled || res.writableEnded) return;
    settled = true;
    sendJson(res, 400, { ok: false, error: 'Could not read reconciliation snapshot.' });
  });
}

module.exports = { handleLeadReconciliationPreview, DEFAULT_MAX_BYTES };
