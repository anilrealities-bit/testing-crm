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

  const NAME_FIELD = /(^|_)(name|full_name|first_name|last_name|person_name)$/i;

  function collectPersonalNames(value, names) {
    if (Array.isArray(value)) {
      value.forEach(item => collectPersonalNames(item, names));
      return;
    }
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      const normalizedKey = key.replace(/[A-Z]/g, c => '_' + c).toLowerCase();
      if (NAME_FIELD.test(normalizedKey) && typeof item === 'string') {
        const candidate = item.trim();
        if (candidate.length >= 3 && /\s/.test(candidate)) names.add(candidate);
      }
      collectPersonalNames(item, names);
    }
  }

  function redactEmbeddedNames(value, names) {
    if (typeof value !== 'string' || !names.size) return value;
    let result = value;
    const orderedNames = Array.from(names).sort((a, b) => b.length - a.length);
    for (const name of orderedNames) {
      const escaped = name.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp('(^|[^A-Za-z0-9])' + escaped + '(?=$|[^A-Za-z0-9])', 'gi');
      result = result.replace(pattern, (match, prefix) => {
        redactedCount++;
        return prefix + '[REDACTED]';
      });
    }
    return result;
  }

  function redact(value, names = new Set()) {
    if (Array.isArray(value)) return value.map(item => redact(item, names));
    if (!value || typeof value !== 'object') {
      if (typeof value === 'string') {
        if (EMAIL_VALUE.test(value.trim())) {
          redactedCount++;
          return '[REDACTED]';
        }
        return redactEmbeddedNames(value, names);
      }
      return value;
    }
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      const normalizedKey = key.replace(/[A-Z]/g, c => '_' + c).toLowerCase();
      if (SECRET.test(key) || PERSONAL.test(normalizedKey)) {
        out[key] = '[REDACTED]';
        redactedCount++;
      } else {
        out[key] = redact(item, names);
      }
    }
    return out;
  }

  function redactWithContext(value) {
    const names = new Set();
    collectPersonalNames(value, names);
    return redact(value, names);
  }

  async function hash(value) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function snapshot({ storage, isAuthorizedAdmin }) {
    if (!storage?.getItem || isAuthorizedAdmin?.() !== true) throw Error('Admin authorization required.');
    const files = {}, entries = [], errors = [];
    redactedCount = 0;
    const parsedValues = {};

    // First pass: read and parse every allowlisted key without changing it.
    for (const [label, key] of Object.entries(K)) {
      try {
        const raw = storage.getItem(key);
        if (raw === null) {
          files[label] = { key, present: false, recordCount: 0, ids: [], checksum: null, data: null };
          entries.push({ label, key, status: 'absent', recordCount: 0 });
          continue;
        }
        try {
          parsedValues[label] = JSON.parse(raw);
        } catch {
          errors.push({ label, key, code: 'INVALID_JSON' });
          entries.push({ label, key, status: 'invalid_json' });
        }
      } catch {
        errors.push({ label, key, code: 'READ_OR_HASH_FAILED' });
        entries.push({ label, key, status: 'failed' });
      }
    }

    // Collect names across all data keys so timeline/activity text can be
    // scrubbed even when the matching structured name is stored elsewhere.
    const personalNames = new Set();
    for (const value of Object.values(parsedValues)) collectPersonalNames(value, personalNames);

    // Second pass: redact, hash and build export metadata.
    for (const [label, value] of Object.entries(parsedValues)) {
      const key = K[label];
      try {
        const redactedValue = redact(value, personalNames);
        const recordCount = Array.isArray(redactedValue) ? redactedValue.length :
          redactedValue && typeof redactedValue === 'object' ? Object.keys(redactedValue).length : 1;
        const ids = Array.isArray(redactedValue)
          ? redactedValue.map(item => item?.id).filter(id => id != null).map(String).sort()
          : redactedValue && typeof redactedValue === 'object' ? Object.keys(redactedValue).sort() : [];
        const checksum = await hash(JSON.stringify(redactedValue));
        const isEmpty = recordCount === 0;
        files[label] = { key, present: true, recordCount, ids, checksum, data: redactedValue };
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
      storageKeysPresent: exported + empty,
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

  // Full-fidelity local backup: preserves client/staff fields. This is intentionally
  // separate from the privacy-redacted diagnostic export above.
  async function fullBackupSnapshot({ storage, isAuthorizedAdmin }) {
    if (!storage?.getItem || isAuthorizedAdmin?.() !== true) throw Error('Admin authorization required.');
    const files = {}, entries = [], errors = [];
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
        const recordCount = Array.isArray(value) ? value.length :
          value && typeof value === 'object' ? Object.keys(value).length : 1;
        const ids = Array.isArray(value)
          ? value.map(item => item?.id).filter(id => id != null).map(String).sort()
          : value && typeof value === 'object' ? Object.keys(value).sort() : [];
        const checksum = await hash(JSON.stringify(value));
        files[label] = { key, present: true, recordCount, ids, checksum, data: value };
        entries.push({ label, key, status: recordCount === 0 ? 'empty' : 'exported', recordCount, checksum });
      } catch {
        errors.push({ label, key, code: 'READ_OR_HASH_FAILED' });
        entries.push({ label, key, status: 'failed' });
      }
    }
    const exported = entries.filter(entry => entry.status === 'exported').length;
    const empty = entries.filter(entry => entry.status === 'empty').length;
    const absent = entries.filter(entry => entry.status === 'absent').length;
    const invalid = entries.filter(entry => entry.status === 'invalid_json').length;
    const failed = entries.filter(entry => entry.status === 'failed').length;
    // A key that is absent is a valid state: it means this browser profile has
    // no value stored for that optional allowlisted key. Completeness means every
    // allowlisted key was read and every present value parsed and hashed safely.
    const complete = entries.length === Object.keys(K).length && invalid === 0 && failed === 0 && errors.length === 0;
    const manifest = {
      format: 'BNR_FULL_LOCAL_BACKUP',
      formatVersion: 1,
      generatedAt: new Date().toISOString(),
      readOnly: true,
      fullFidelity: true,
      sensitiveDataIncluded: true,
      encryption: 'none; downloaded JSON contains personal and business data',
      scope: 'Allowlisted CRM data in this device browser Local Storage only; not a full server, Supabase, Auth, Storage or IndexedDB backup.',
      source: 'same-origin Local Storage allowlist',
      storageKeysExpected: Object.keys(K).length,
      storageKeysExported: exported,
      storageKeysEmpty: empty,
      storageKeysPresent: exported + empty,
      storageKeysAbsent: absent,
      storageKeysInvalid: invalid,
      storageKeysFailed: failed,
      complete,
      completeness: complete ? 'complete' : 'partial',
      redaction: { applied: false, fieldsOrValuesRedacted: 0 },
      errors,
      entries
    };
    return { manifest, files, complete };
  }

  function downloadFullBackup(data) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'BNR-Full-Local-Backup-' + data.manifest.generatedAt.replace(/[:.]/g, '-') + '.json';
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    createFullBackupSnapshot: fullBackupSnapshot,
    downloadFullBackupSnapshot: downloadFullBackup,
    redactSensitiveFields: redact
  };
})(window);
