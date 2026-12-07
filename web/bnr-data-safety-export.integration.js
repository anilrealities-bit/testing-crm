'use strict';
(function (w, d) {
  let pending = null;

  async function verify() {
    const response = await fetch('/api/auth/session', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return false;
    const payload = await response.json();
    const role = String(payload.role || '').toUpperCase().replace(/[\\s-]+/g, '_');
    return payload.ok === true && (role === 'ADMIN' || role === 'ROOT_ADMIN');
  }

  async function mount() {
    if (d.getElementById('bnrDataSafetyExportPanel')) return { mounted: true, existing: true };
    const root = d.getElementById('viewSettings');
    if (!root) return { mounted: false };
    if (pending) return pending;

    pending = (async () => {
      let authorized = false;
      try { authorized = await verify(); } catch {}
      if (!authorized) return { mounted: false, reason: 'ADMIN_SESSION_NOT_VERIFIED' };

      const card = d.createElement('section');
      card.id = 'bnrDataSafetyExportPanel';
      card.className = 'panel-card-v2';
      card.style.cssText = 'margin:16px;padding:16px;border-radius:14px';
      card.innerHTML = `
        <strong>🛡️ BNR Data Safety Export</strong>
        <p style="font-size:13px;line-height:1.5">Read-only exports of approved CRM data stored on this device. No upload, restore or delete.</p>
        <button type="button" id="bnrDataSafetyExportButton" class="btn-primary">Prepare privacy-safe diagnostic export</button>
        <p style="font-size:12px;line-height:1.5;margin-top:10px">Full-fidelity backup includes client and staff names, phone numbers, email addresses and business records. It downloads as an unencrypted JSON file. Store it securely and do not share it.</p>
        <button type="button" id="bnrFullLocalBackupButton" class="btn-primary">Prepare full-fidelity local backup</button>
        <p id="bnrDataSafetyExportStatus" role="status" aria-live="polite" style="font-size:12px"></p>
      `;
      root.appendChild(card);

      const safeButton = card.querySelector('#bnrDataSafetyExportButton');
      const fullButton = card.querySelector('#bnrFullLocalBackupButton');
      const status = card.querySelector('[role=status]');

      safeButton.onclick = async () => {
        safeButton.disabled = true;
        status.textContent = 'Verifying admin session…';
        try {
          if (!await verify()) throw Error('Admin session expired. Log in again.');
          const data = await w.BnrDataSafetyExport.createExportSnapshot({
            storage: localStorage, isAuthorizedAdmin: () => true
          });
          w.BnrDataSafetyExport.downloadSnapshot(data);
          status.textContent = data.complete
            ? 'Privacy-safe diagnostic export complete. ' + data.manifest.storageKeysExported + ' non-empty and ' + data.manifest.storageKeysEmpty + ' empty keys; ' + data.manifest.storageKeysExpected + ' total. ' + data.manifest.redaction.fieldsOrValuesRedacted + ' sensitive field(s) redacted.'
            : 'Partial diagnostic export: ' + data.manifest.storageKeysExported + ' exported; ' + data.manifest.storageKeysEmpty + ' empty; ' + data.manifest.storageKeysAbsent + ' absent; ' + data.manifest.storageKeysInvalid + ' invalid; ' + data.manifest.storageKeysFailed + ' failed. Not a recoverable full backup.';
        } catch (error) {
          status.textContent = 'Export stopped: ' + String(error.message || error);
        } finally { safeButton.disabled = false; }
      };

      fullButton.onclick = async () => {
        if (!w.confirm('This backup contains unredacted client and staff personal data. It downloads to this device as an unencrypted JSON file. Continue only if you can store it securely. Continue?')) return;
        fullButton.disabled = true;
        status.textContent = 'Verifying admin session and preparing full-fidelity local backup…';
        try {
          if (!await verify()) throw Error('Admin session expired. Log in again.');
          const data = await w.BnrDataSafetyExport.createFullBackupSnapshot({
            storage: localStorage, isAuthorizedAdmin: () => true
          });
          w.BnrDataSafetyExport.downloadFullBackupSnapshot(data);
          status.textContent = data.complete
            ? 'Full-fidelity local backup downloaded. ' + data.manifest.storageKeysExported + ' non-empty and ' + data.manifest.storageKeysEmpty + ' empty keys; ' + data.manifest.storageKeysExpected + ' total. Sensitive data is included. This is not a server/Supabase backup.'
            : 'PARTIAL full-fidelity backup downloaded: ' + data.manifest.storageKeysExported + ' exported; ' + data.manifest.storageKeysEmpty + ' empty; ' + data.manifest.storageKeysAbsent + ' absent; ' + data.manifest.storageKeysInvalid + ' invalid; ' + data.manifest.storageKeysFailed + ' failed. Do not treat this as complete.';
        } catch (error) {
          status.textContent = 'Full backup stopped: ' + String(error.message || error);
        } finally { fullButton.disabled = false; }
      };

      return { mounted: true, authorized: true };
    })();

    try { return await pending; } finally { pending = null; }
  }

  w.mountBnrDataSafetyExport = mount;
})(window, document);
