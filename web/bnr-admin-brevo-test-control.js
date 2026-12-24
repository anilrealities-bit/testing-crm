/* BNR Admin-only controlled Brevo test email control.
 * Visibility is gated by the server-side Admin session endpoint; the send route
 * independently enforces the same authorization. No employee/account workflow.
 */
(function () {
  'use strict';
  if (window.__bnrAdminBrevoTestControlLoaded) return;
  window.__bnrAdminBrevoTestControlLoaded = true;

  var statusUrl = '/api/admin/brevo-email/status';
  var sendUrl = '/api/admin/brevo-email/test-send';
  var buttonId = 'bnrAdminBrevoTestEmailButton';
  var statusId = 'bnrAdminBrevoTestEmailStatus';
  var checking = false;
  var sent = false;

  function addControl() {
    if (document.getElementById(buttonId)) return;
    var wrap = document.createElement('div');
    wrap.id = 'bnrAdminBrevoTestEmailControl';
    wrap.style.cssText = 'position:fixed;right:16px;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:99990;display:flex;flex-direction:column;align-items:flex-end;gap:7px;max-width:calc(100vw - 32px);font-family:inherit;';
    var status = document.createElement('div');
    status.id = statusId;
    status.setAttribute('role', 'status');
    status.style.cssText = 'display:none;max-width:320px;padding:9px 12px;border:1px solid #D9A441;border-radius:10px;background:#071F43;color:#FFFFFF;font-size:12px;line-height:1.4;box-shadow:0 4px 14px rgba(0,0,0,.2);';
    var button = document.createElement('button');
    button.id = buttonId;
    button.type = 'button';
    button.textContent = '✉ Send Test Email';
    button.style.cssText = 'border:1px solid #B8892E;border-radius:999px;padding:12px 18px;background:linear-gradient(180deg,#FFE39A 0%,#F3C66A 45%,#D9A441 100%);color:#061832;font-size:13px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,.22);cursor:pointer;min-height:44px;';
    button.addEventListener('click', async function () {
      if (sent || button.disabled) return;
      if (!window.confirm('Brevo test email sirf admin@bombaynestrealities.com par bhejna hai? Isse koi employee account ya password create nahi hoga.')) return;
      button.disabled = true;
      button.textContent = 'Sending…';
      status.style.display = 'block';
      status.textContent = 'Brevo ko test email bheja ja raha hai…';
      try {
        var response = await fetch(sendUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json' }
        });
        var payload = await response.json().catch(function () { return {}; });
        if (!response.ok || !payload.ok) throw new Error(payload.error || 'Test email request failed (HTTP ' + response.status + ').');
        sent = true;
        button.textContent = '✓ Test Accepted';
        status.textContent = 'Brevo ne test email accept kar liya. admin@bombaynestrealities.com ka Inbox aur Spam folder check karein. Provider acceptance inbox delivery ki guarantee nahi hai.';
      } catch (error) {
        button.disabled = false;
        button.textContent = '✉ Retry Test Email';
        status.textContent = 'Test email fail hua: ' + (error && error.message ? error.message : 'Unknown error');
      }
    });
    wrap.appendChild(status);
    wrap.appendChild(button);
    document.body.appendChild(wrap);
  }

  async function checkAdminSession() {
    if (checking || sent || document.getElementById(buttonId)) return;
    checking = true;
    try {
      var response = await fetch(statusUrl, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Cache-Control': 'no-store' },
        cache: 'no-store'
      });
      if (response.ok) {
        var payload = await response.json().catch(function () { return {}; });
        if (payload && payload.ok) addControl();
      }
    } catch (_) {
      // Stay hidden when the server/session cannot verify Admin access.
    } finally {
      checking = false;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAdminSession, { once: true });
  } else {
    checkAdminSession();
  }
  window.setInterval(checkAdminSession, 5000);
})();
