'use strict';
(function (w) {
  const K = {
    properties: 'bnr_crm_v3_properties',
    leads: 'bnr_crm_v3_leads',
    activities: 'bnr_crm_v3_activities',
    team: 'bnr_crm_v3_team',
    attendance: 'bnr_crm_v3_attendance',
    teamSessions: 'bnr_crm_v3_team_sessions',
    teamTimeline: 'bnr_crm_v3_team_timeline',
    deletedLeadIds: 'bnr_crm_deleted_lead_ids',
    deletedPropertyIds: 'bnr_crm_deleted_prop_ids',
    deletedTeamIds: 'bnr_crm_deleted_team_ids'
  };
  const SECRET = /^(password|passwd|secret|token|access[_-]?token|refresh[_-]?token|id[_-]?token|cookie|authorization|credential|api[_-]?key|private[_-]?key|otp|auth[_-]?token)$/i;
  const PERSONAL = /(^|_)(email|e_mail|phone|mobile|mobile_number|phone_number|contact_number|name|full_name|first_name|last_name|person_name|address|street_address|home_address)$/i;
  const EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  let redactedCount = 0;

  function redact(value) {
    if (Array.isArray(value)) return value.map(redact);
    if (!value || typeof value !== 'object') {
      if (typeof value === 'string' && EMAIL_VALUE.test(value.trim())) {
        redactedCount++;
        return '[REDACTED]';
      }
      return value;
    }
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (SECRET.test(key) || PERSONAL.test(key.replace(/[A-Z]/g, c => '_' + c).toLowerCase())) {
        out[key] = '[REDACTED]';
        redactedCount++;
      } else {
        out[key] = redact(item);
      }
    }
    return out;
  }

  async function hash(value) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function snapshot({ storage, isAuthorizedAdmin }) {
    if (!storage?.getItem || isAuthorizedAdmin?.() !== true) throw Error('Admin authorization required.');
    const files = {}, entries = [], errors = [];
    redactedCount = 0;

    for (const [label, key] of Object.entries(K)) {
      try {
        const raw = storage.getItem(key);
        if (raw === null) {
          files[label] = { key, present: false, recordCount: 0, ids: [], checksum: null, data: null };
          entries.push({ label, key, status: 'absent', recordCount: 0 });
          continue;
        }
        let value;
        try { value = JSON.parse(raw); }
        catch {
          errors.push({ label, key, code: 'INVALID_JSON' });
          entries.push({ label, key, status: 'invalid_json' });
          continue;
        }
        value = redact(value);
        const recordCount = Array.isArray(value) ? value.length :
          value && typeof value === 'object' ? Object.keys(value).length : 1;
        const ids = Array.isArray(value)
          ? value.map(item => item?.id).filter(id => id != null).map(String).sort()
          : value && typeof value === 'object' ? Object.keys(value).sort() : [];
        const checksum = await hash(JSON.stringify(value));
        const isEmpty = recordCount === 0;
        files[label] = { key, present: true, recordCount, ids, checksum, data: value };
        entries.push({ label, key, status: isEmpty ? 'empty' : 'exported', recordCount, checksum });
      } catch {
        errors.push({ label, key, code: 'READ_OR_HASH_FAILED' });
        entries.push({ label, key, status: 'failed' });
      }
    }

    let indexedDb = {
      inspected: false, supported: false, databaseNames: [],
      note: 'Metadata listing unavailable; no database opened.'
    };
    try {
      if (w.indexedDB?.databases) {
        const databases = await w.indexedDB.databases();
        indexedDb = {
          inspected: true, supported: true,
          databaseNames: databases.map(item => item.name).filter(Boolean),
          note: 'Metadata only; no database opened or read.'
        };
      }
    } catch {
      indexedDb.note = 'Metadata inspection failed; no database opened or read.';
    }

    const exported = entries.filter(entry => entry.status === 'exported').length;
    const empty = entries.filter(entry => entry.status === 'empty').length;
    const absent = entries.filter(entry => entry.status === 'absent').length;
    const invalid = entries.filter(entry => entry.status === 'invalid_json').length;
    const failed = entries.filter(entry => entry.status === 'failed').length;
    const validPresent = exported + empty;
    const isComplete = validPresent === Object.keys(K).length && errors.length === 0;
    const manifest = {
      format: 'BNR_DATA_SAFETY_EXPORT',
      formatVersion: 2,
      generatedAt: new Date().toISOString(),
      readOnly: true,
      scope: 'This device browser Local Storage only; not a full server or Supabase backup.',
      source: 'same-origin Local Storage allowlist',
      storageKeysExpected: Object.keys(K).length,
      storageKeysExported: exported,
      storageKeysEmpty: empty,
      storageKeysPresent: validPresent,
      storageKeysAbsent: absent,
      storageKeysInvalid: invalid,
      storageKeysFailed: failed,
      complete: isComplete,
      completeness: isComplete ? 'complete' : 'partial',
      redaction: { applied: true, fieldsOrValuesRedacted: redactedCount },
      errors, entries, indexedDb
    };
    return { manifest, files, complete: manifest.complete };
  }

  function download(data) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'BNR-Data-Safety-Export-' + data.manifest.generatedAt.replace(/[:.]/g, '-') + '.json';
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  w.BnrDataSafetyExport = {
    DATA_KEYS: K,
    createExportSnapshot: snapshot,
    downloadSnapshot: download,
    redactSensitiveFields: redact
  };
})(window);
