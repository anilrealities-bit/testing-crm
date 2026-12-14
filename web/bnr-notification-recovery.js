'use strict';
/* BNR notification recovery: bounded, repeat-safe setup; no auth or permission bypass. */
(function () {
  if (window.__bnrNotificationRecoveryInstalled) return;
  window.__bnrNotificationRecoveryInstalled = true;
  const gate = document.getElementById('bnrNotificationGate');
  const status = document.getElementById('bnrGateStatus');
  const TIMEOUT = 12000;
  let setupPromise = null;
  let onboardingPromise = null;

  function show(message) {
    if (gate) gate.classList.add('is-visible');
    if (status && message) { status.textContent = message; status.classList.add('is-visible'); }
  }
  function hide() {
    if (gate) gate.classList.remove('is-visible');
    if (status) status.classList.remove('is-visible');
  }
  function bounded(promise, label) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + ' timed out. Please retry.')), TIMEOUT); })
    ]).finally(() => clearTimeout(timer));
  }
  async function request(url, options, label) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    catch (error) {
      if (error && error.name === 'AbortError') throw new Error(label + ' timed out. Check your connection and retry.');
      throw error;
    } finally { clearTimeout(timer); }
  }
  function isIOS() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isAndroid() {
    return /Android/i.test(navigator.userAgent || '');
  }
  function blockedPermissionMessage() {
    const site = (window.location && window.location.host) || 'this CRM website';
    if (isAndroid()) {
      if (isStandalone()) {
        return 'Android has blocked notifications for the installed Bombay Nest app. Open Android Settings → Apps → Bombay Nest → Notifications → Allow notifications. If Bombay Nest is not listed, open Chrome → Settings → Site settings → Notifications → ' + site + ' → Allow. Then reopen BNR CRM and tap Enable Notifications.';
      }
      return 'Chrome on Android has blocked notifications for ' + site + '. Open Chrome → ⋮ → Settings → Site settings → Notifications → ' + site + ' → Allow. Also check Android Settings → Apps → Chrome → Notifications → Allow notifications. Then return to BNR CRM and tap Enable Notifications.';
    }
    if (isIOS()) {
      return 'iPhone has blocked notifications for this web app. Open Settings → Apps → Bombay Nest → Notifications, turn on Allow Notifications, then return to the Bombay Nest Home Screen app.';
    }
    return 'This browser has blocked notifications for this CRM website. Open your browser settings → Site settings → Notifications, allow this website, then return to BNR CRM and tap Enable Notifications.';
  }
  function isStandalone() {
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true;
  }
  function decodeKey(value) {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    return Uint8Array.from(atob(padded), ch => ch.charCodeAt(0));
  }
  async function registrationReady() {
    if (!('serviceWorker' in navigator)) throw new Error('This browser does not support service workers.');
    let registration = await bounded(navigator.serviceWorker.getRegistration('/'), 'Service worker lookup');
    if (!registration) registration = await bounded(
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }), 'Service worker registration'
    );
    return bounded(navigator.serviceWorker.ready, 'Service worker activation');
  }
  async function serverKey() {
    const response = await request('/api/notifications/push-key', {
      credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }
    }, 'Notification server check');
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.publicKey) throw new Error(payload.error || 'Notification service is unavailable. Contact the CRM administrator.');
    const key = decodeKey(payload.publicKey);
    if (key.length !== 65) throw new Error('The notification server returned an invalid push key.');
    return key;
  }
  function matchesKey(subscription, key) {
    const current = subscription && subscription.options && subscription.options.applicationServerKey;
    return !!current && current.byteLength === key.byteLength &&
      key.every((byte, index) => byte === new Uint8Array(current)[index]);
  }
  async function save(subscription) {
    const response = await request('/api/notifications/push-subscription', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        deviceLabel: isIOS() ? 'iPhone / iPad' : 'CRM browser'
      })
    }, 'Device registration');
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      if (response.status === 401 || response.status === 403) throw new Error('Your secure CRM session expired. Sign in again, then enable notifications.');
      throw new Error(payload.error || 'Device registration could not be saved. Please retry.');
    }
  }
  async function enable() {
    if (setupPromise) return setupPromise;
    setupPromise = (async () => {
      if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
        throw new Error('This browser cannot receive push notifications. Use the installed BNR CRM app on a supported device.');
      }
      if (isIOS() && !isStandalone()) throw new Error('On iPhone, first open BNR CRM in Safari, tap Share → Add to Home Screen, then launch the “Bombay Nest” Home Screen icon and tap Enable Notifications.');
      // Permission is requested immediately from the user's click, before any async network work.
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        if (permission === 'denied') throw new Error(blockedPermissionMessage());
        throw new Error('Notification permission was not granted. Please retry.');
      }
      const [key, registration] = await Promise.all([serverKey(), registrationReady()]);
      let subscription = await bounded(registration.pushManager.getSubscription(), 'Existing subscription check');
      if (subscription && !matchesKey(subscription, key)) {
        await bounded(subscription.unsubscribe(), 'Old subscription replacement');
        subscription = null;
      }
      if (!subscription) subscription = await bounded(
        registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
        'Phone notification subscription'
      );
      await save(subscription);
      hide();
      if (typeof window.showToast === 'function') window.showToast('Phone notifications enabled on this device.', 'success');
      return true;
    })().catch(error => {
      console.warn('BNR notification setup:', error);
      show(error && error.message ? error.message : 'Could not enable notifications. Please retry.');
      if (typeof window.showToast === 'function') window.showToast(error.message || 'Could not enable notifications.', 'error');
      return false;
    }).finally(() => { setupPromise = null; });
    return setupPromise;
  }
  async function checkOnboarding() {
    if (onboardingPromise) return onboardingPromise;
    onboardingPromise = (async () => {
      const shell = document.getElementById('appShell');
      if (!shell || !shell.classList.contains('active-session')) return;
      if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
        show('This browser cannot receive push notifications. Open BNR CRM in a supported browser or installed app.'); return;
      }
      if (Notification.permission === 'denied') {
        show(blockedPermissionMessage()); return;
      }
      if (Notification.permission !== 'granted') {
        show('Tap Enable Notifications and allow the iPhone permission prompt to register this device.'); return;
      }
      try {
        const [key, registration] = await Promise.all([serverKey(), registrationReady()]);
        const subscription = await bounded(registration.pushManager.getSubscription(), 'Existing subscription check');
        if (!subscription) { show('Notifications are allowed, but this device is not registered yet. Tap Enable Notifications to finish setup.'); return; }
        if (!matchesKey(subscription, key)) { show('This device needs a notification connection refresh. Tap Enable Notifications to reconnect safely.'); return; }
        await save(subscription);
        hide();
      } catch (error) {
        console.warn('BNR notification onboarding check:', error);
        show((error && error.message) || 'Could not verify this device. Tap Enable Notifications to retry.');
      }
    })().finally(() => { onboardingPromise = null; });
    return onboardingPromise;
  }
  window.enableBnrPhoneNotifications = enable;
  window.bnrCheckNotificationOnboarding = checkOnboarding;
  window.bnrHideNotificationGate = hide;
  window.addEventListener('pageshow', () => {
    if (document.getElementById('appShell')?.classList.contains('active-session')) checkOnboarding();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && document.getElementById('appShell')?.classList.contains('active-session')) checkOnboarding();
  });
})();
