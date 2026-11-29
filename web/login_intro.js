/**
 * BOMBAY NEST REALITIES CRM — ISOLATED PREMIUM LOGIN INTRO MODULE
 * Self-contained 8.000-second logo reveal video & uploaded background music.
 * Does NOT modify any existing CRM theme, styles, authentication, or modules.
 */
(function () {
  'use strict';

  const VIDEO_SRC = '/assets/aistudio/WhatsApp_Video_2026-11-06_at_5.40.32_AM_16f5256c.mp4';
  const AUDIO_SRC = '/assets/aistudio/WhatsApp_Audio_2026-11-06_at_6.32.34_AM_dba55254.mpeg';
  const INTRO_DURATION_MS = 8000;

  let sharedAudioCtx = null;
  let activeAudioNodes = [];
  let activeHtmlAudio = null;
  let introFallbackTimer = null;
  let introCompleted = false;
  let audioStartedForCurrentIntro = false;
  let preloadedBlobUrl = null;
  let preloadedAudioArrayBuffer = null;
  let preloadedAudioBuffer = null;
  let iosHapticLabelEl = null;

  // Preload video and audio assets into memory for zero-lag playback on iPhone Safari, Android & Desktop
  function preloadIntroAssets() {
    try {
      if (typeof fetch !== 'function') return;

      // 1. Video asset pre-fetch
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        fetch(VIDEO_SRC)
          .then(function (res) {
            if (!res.ok) throw new Error('Video fetch status ' + res.status);
            return res.blob();
          })
          .then(function (blob) {
            if (blob && blob.size > 0) {
              preloadedBlobUrl = URL.createObjectURL(blob);
            }
          })
          .catch(function () {});
      }

      // 2. Audio asset pre-fetch & decode for zero-latency Web Audio playback
      fetch(AUDIO_SRC)
        .then(function (res) {
          if (!res.ok) throw new Error('Audio fetch status ' + res.status);
          return res.arrayBuffer();
        })
        .then(function (ab) {
          if (ab && ab.byteLength > 0) {
            preloadedAudioArrayBuffer = ab;
            attemptDecodeAudioBuffer();
          }
        })
        .catch(function () {});
    } catch (e) {}
  }

  function attemptDecodeAudioBuffer() {
    try {
      if (!preloadedAudioArrayBuffer || preloadedAudioBuffer) return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioContextClass();
      }
      const abCopy = preloadedAudioArrayBuffer.slice(0);
      sharedAudioCtx.decodeAudioData(
        abCopy,
        function (decoded) {
          if (decoded) {
            preloadedAudioBuffer = decoded;
          }
        },
        function () {}
      );
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', preloadIntroAssets);
  } else {
    preloadIntroAssets();
  }

  // Unlock & warm Web Audio API on any click/touch inside the login screen (including iOS Safari silent buffer unlock)
  function unlockWebAudioOnInteraction() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioContextClass();
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(function () {});
      }
      // Play a 1-sample silent buffer on user gesture to fully unlock WebKit/iOS Safari AudioContext output
      const silentBuf = sharedAudioCtx.createBuffer(1, 1, 22050);
      const src = sharedAudioCtx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(sharedAudioCtx.destination);
      if (typeof src.start === 'function') {
        src.start(0);
      }
      attemptDecodeAudioBuffer();
    } catch (e) {}
  }

  document.addEventListener('pointerdown', unlockWebAudioOnInteraction, { passive: true });
  document.addEventListener('touchstart', unlockWebAudioOnInteraction, { passive: true });
  document.addEventListener('touchend', unlockWebAudioOnInteraction, { passive: true });
  document.addEventListener('click', unlockWebAudioOnInteraction, { passive: true });

  /**
   * Ensure hidden iOS 17.4+ / iOS 18+ switch control exists for Safari Taptic Engine attempt
   */
  function ensureIOSSwitchHapticDOM() {
    try {
      if (iosHapticLabelEl) return iosHapticLabelEl;
      if (!document.body) return null;
      const wrap = document.createElement('div');
      wrap.id = 'bnrIntroHapticSwitchWrap';
      wrap.setAttribute('aria-hidden', 'true');
      wrap.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
      wrap.innerHTML = '<input type="checkbox" id="bnrIntroHapticSwitchInput" switch /><label for="bnrIntroHapticSwitchInput" id="bnrIntroHapticSwitchLabel"></label>';
      document.body.appendChild(wrap);
      iosHapticLabelEl = document.getElementById('bnrIntroHapticSwitchLabel');
      return iosHapticLabelEl;
    } catch (e) {
      return null;
    }
  }

  /**
   * Trigger native mobile haptic vibration where supported:
   * 1. Android Chrome / W3C Vibration API: navigator.vibrate([110, 45, 140])
   * 2. iOS 17.4+/18+ Safari Switch Taptic fallback
   */
  function triggerOptionalHapticVibration() {
    let vibrateApiSupported = false;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        vibrateApiSupported = Boolean(navigator.vibrate([110, 45, 140]));
      }
    } catch (e) {}

    try {
      const lbl = ensureIOSSwitchHapticDOM();
      if (lbl && typeof lbl.click === 'function') {
        lbl.click();
      }
    } catch (e) {}

    return vibrateApiSupported;
  }

  // Stop any active Web Audio nodes or HTML audio instances cleanly to prevent overlapping
  function stopCinematicAudio() {
    try {
      activeAudioNodes.forEach(function (node) {
        try {
          if (typeof node.stop === 'function') node.stop();
          if (typeof node.disconnect === 'function') node.disconnect();
        } catch (e) {}
      });
      activeAudioNodes = [];

      if (activeHtmlAudio) {
        try {
          activeHtmlAudio.pause();
          activeHtmlAudio.currentTime = 0;
        } catch (e) {}
        activeHtmlAudio = null;
      }
    } catch (e) {}
  }

  /**
   * Plays the uploaded intro background music (/assets/aistudio/WhatsApp_Audio_2026-11-06_at_6.32.34_AM_dba55254.mpeg)
   * synchronized perfectly with the video starting from frame 0.
   * - Smooth fade-in (0.00s -> 0.25s)
   * - Fits full 8.000s intro duration
   * - Smooth fade-out (7.40s -> 7.95s)
   * - Complete cutoff on Skip or intro finish
   * - No duplicate or overlapping audio
   */
  // The cleaned intro video contains the original soundtrack. Do not play the old separate audio asset.
  function startLuxuryCinematicSoundtrack() {
    stopCinematicAudio();
    return true;
  }

  // Keep overlay dimensions synced to exact visible viewport on iPhone Safari/PWA, Android & desktop
  function syncOverlayViewportBounds() {
    try {
      const overlay = document.getElementById('bnrLoginIntroOverlay');
      if (!overlay || overlay.style.display === 'none') return;
      // Use the CSS dynamic viewport instead of visualViewport.height: on iOS Safari
      // visualViewport can exclude the status/safe-area region and leave dark bands.
      overlay.style.top = 'calc(-1 * env(safe-area-inset-top, 0px))';
      overlay.style.left = '0';
      overlay.style.width = '100vw';
      overlay.style.height = 'calc(100dvh + env(safe-area-inset-top, 0px))';
    } catch (e) {}
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', syncOverlayViewportBounds);
    window.addEventListener('orientationchange', syncOverlayViewportBounds);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', syncOverlayViewportBounds);
    }
  }

  // Inject isolated styles and overlay container once
  function ensureIntroOverlayDOM() {
    let overlay = document.getElementById('bnrLoginIntroOverlay');
    if (overlay) return overlay;

    const styleEl = document.createElement('style');
    styleEl.id = 'bnrLoginIntroIsolatedStyles';
    styleEl.textContent = `
      #bnrLoginIntroOverlay {
        position: fixed;
        top: calc(-1 * env(safe-area-inset-top, 0px));
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: calc(100% + env(safe-area-inset-top, 0px));
        max-width: 100vw;
        max-height: none;
        min-height: 100vh;
        min-height: 100dvh;
        /* Full-bleed video canvas; controls retain their own safe-area offsets. */
        padding: 0;
        box-sizing: border-box;
        background: #04132C;
        z-index: 999999;
        display: none;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
        opacity: 1;
        transition: opacity 0.35s ease;
      }
      #bnrLoginIntroOverlay.bnr-intro-visible {
        display: flex !important;
      }
      #bnrLoginIntroOverlay.bnr-intro-fadeout {
        opacity: 0;
      }
      #bnrLoginIntroVideoWrap {
        width: 100%;
        height: 100%;
        max-width: 100%;
        max-height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        box-sizing: border-box;
      }
      #bnrLoginIntroVideo {
        width: 100%;
        height: 100%;
        max-width: 100%;
        max-height: 100%;
        object-fit: contain !important;
        object-position: center center !important;
        background: #04132C;
        display: block;
        margin: auto;
        pointer-events: none;
      }
      /* Keep the complete original video visible on every screen size.
         Contain prevents portrait phones from cropping the video edges. */
      @media (max-aspect-ratio: 1/1) {
        #bnrLoginIntroVideo {
          object-fit: contain !important;
          object-position: center center !important;
          transform: none !important;
        }
      }
      #bnrLoginIntroSkipBtn {
        position: absolute;
        top: calc(env(safe-area-inset-top, 0px) + 16px);
        right: calc(env(safe-area-inset-right, 0px) + 16px);
        background: rgba(7, 31, 67, 0.82);
        border: 1.5px solid rgba(217, 164, 65, 0.8);
        color: #F3C66A;
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.6px;
        padding: 8px 16px;
        border-radius: 999px;
        cursor: pointer;
        z-index: 10;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: transform 0.15s ease, background 0.15s ease;
      }
      #bnrLoginIntroSkipBtn:hover {
        background: rgba(217, 164, 65, 0.22);
        transform: translateY(-1px);
      }
      #bnrLoginIntroAudioUnlockBtn {
        position: absolute;
        bottom: calc(env(safe-area-inset-bottom, 0px) + 24px);
        left: 50%;
        transform: translateX(-50%);
        background: rgba(7, 31, 67, 0.88);
        border: 1px solid rgba(217, 164, 65, 0.7);
        color: #F8FAFC;
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 11px;
        font-weight: 700;
        padding: 7px 14px;
        border-radius: 999px;
        cursor: pointer;
        z-index: 10;
        display: none;
        align-items: center;
        gap: 6px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
      }
    `;
    document.head.appendChild(styleEl);

    overlay = document.createElement('div');
    overlay.id = 'bnrLoginIntroOverlay';
    overlay.innerHTML = `
      <div id="bnrLoginIntroVideoWrap">
        <video
          id="bnrLoginIntroVideo"
          src="${VIDEO_SRC}"
          playsinline
          webkit-playsinline
          preload="auto"
        ></video>
      </div>
      <button type="button" id="bnrLoginIntroSkipBtn" title="Skip Intro">
        Skip Intro <span>⏭</span>
      </button>
      <button type="button" id="bnrLoginIntroAudioUnlockBtn" title="Enable Cinematic Audio">
        🔊 Tap for Music
      </button>
    `;
    document.body.appendChild(overlay);
    ensureIOSSwitchHapticDOM();
    return overlay;
  }

  /**
   * Plays the complete 8.000-second luxury intro on EVERY successful fresh login and then invokes onComplete().
   * - Plays full 8-second duration on every successful login.
   * - Keeps the Skip button available so the user can manually skip whenever they want.
   * - Synchronizes the uploaded audio track with the start of video playback.
   */
  window.playBnrLuxuryLoginIntro = function (userId, onComplete) {
    try {
      const overlay = ensureIntroOverlayDOM();
      const video = document.getElementById('bnrLoginIntroVideo');
      const skipBtn = document.getElementById('bnrLoginIntroSkipBtn');
      const soundBtn = document.getElementById('bnrLoginIntroAudioUnlockBtn');

      if (!overlay || !video) {
        if (typeof onComplete === 'function') onComplete();
        return;
      }

      introCompleted = false;
      audioStartedForCurrentIntro = false;
      if (introFallbackTimer) {
        clearTimeout(introFallbackTimer);
        introFallbackTimer = null;
      }

      if (skipBtn) {
        skipBtn.style.display = 'inline-flex';
      }

      function finishIntroAndOpenDashboard() {
        if (introCompleted) return;
        introCompleted = true;
        if (introFallbackTimer) {
          clearTimeout(introFallbackTimer);
          introFallbackTimer = null;
        }
        stopCinematicAudio();
        try {
          video.onplaying = null;
          video.onended = null;
          video.onerror = null;
          video.pause();
        } catch (e) {}

        overlay.classList.add('bnr-intro-fadeout');
        setTimeout(function () {
          overlay.classList.remove('bnr-intro-visible', 'bnr-intro-fadeout');
          overlay.style.display = 'none';
          if (typeof onComplete === 'function') {
            onComplete();
          }
        }, 260);
      }

      if (skipBtn) {
        skipBtn.onclick = function (e) {
          if (e) e.stopPropagation();
          finishIntroAndOpenDashboard();
        };
      }

      // Fail-safe error handler: if video fails to load, proceed directly to dashboard
      video.onerror = function () {
        finishIntroAndOpenDashboard();
      };

      // Allow the complete 8.000-second video to finish naturally before opening dashboard
      video.onended = function () {
        finishIntroAndOpenDashboard();
      };

      function triggerSynchronizedIntroStart() {
        if (audioStartedForCurrentIntro || introCompleted) return;
        audioStartedForCurrentIntro = true;

        // Trigger native haptic feedback (where supported) + play synchronized embedded video audio
        triggerOptionalHapticVibration();
        const audioRunning = startLuxuryCinematicSoundtrack();

        if (soundBtn) {
          if (!audioRunning && sharedAudioCtx && sharedAudioCtx.state !== 'running') {
            soundBtn.style.display = 'inline-flex';
            soundBtn.onclick = function (e) {
              if (e) e.stopPropagation();
              soundBtn.style.display = 'none';
              unlockWebAudioOnInteraction();
              startLuxuryCinematicSoundtrack();
            };
          } else {
            soundBtn.style.display = 'none';
          }
        }

        // Safety ceiling set well past the full 8.000s duration so it never trims the video
        if (introFallbackTimer) clearTimeout(introFallbackTimer);
        introFallbackTimer = setTimeout(function () {
          finishIntroAndOpenDashboard();
        }, INTRO_DURATION_MS + 1500);
      }

      video.onplaying = function () {
        triggerSynchronizedIntroStart();
      };

      // Reset video to 0.00s and play the original embedded video audio
      const desiredSrc = preloadedBlobUrl || VIDEO_SRC;
      if (video.getAttribute('src') !== desiredSrc && (!video.src || !video.src.endsWith(desiredSrc))) {
        video.src = desiredSrc;
      }
      video.loop = false;
      video.muted = false;
      try {
        video.currentTime = 0;
      } catch (e) {}

      overlay.style.display = 'flex';
      overlay.classList.remove('bnr-intro-fadeout');
      overlay.classList.add('bnr-intro-visible');
      syncOverlayViewportBounds();

      // Start playback and synchronize audio/haptics with video frame 0
      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(function () {
            triggerSynchronizedIntroStart();
          })
          .catch(function () {
            finishIntroAndOpenDashboard();
          });
      } else {
        triggerSynchronizedIntroStart();
      }
    } catch (err) {
      console.warn('Intro fallback directly to dashboard:', err);
      if (typeof onComplete === 'function') onComplete();
    }
  };


  // BNR personal welcome screen — shown after the existing 8-second intro.
  let welcomeTimer = null;
  function showBnrPersonalWelcome(displayName) {
    try {
      let overlay = document.getElementById('bnrPersonalWelcomeOverlay');
      if (!overlay) {
        const style = document.createElement('style');
        style.id = 'bnrPersonalWelcomeStyles';
        style.textContent = `
          #bnrPersonalWelcomeOverlay {
            position: fixed; inset: 0; z-index: 1000000;
            display: flex; align-items: center; justify-content: center;
            overflow: hidden; padding: max(28px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom));
            box-sizing: border-box; opacity: 0; background:
              radial-gradient(ellipse at 50% 42%, rgba(20,55,99,.42) 0%, transparent 58%),
              linear-gradient(145deg, #040F22 0%, #071F43 58%, #0B2A55 100%);
            transition: opacity .35s ease;
          }
          #bnrPersonalWelcomeOverlay.is-visible { opacity: 1; }
          #bnrPersonalWelcomeOverlay:before,
          #bnrPersonalWelcomeOverlay:after {
            content: ""; position: absolute; width: 74vw; height: 74vw; max-width: 560px; max-height: 560px;
            border: 1px solid rgba(217,164,65,.18); border-radius: 50%; pointer-events: none;
          }
          #bnrPersonalWelcomeOverlay:before { transform: translate(-32%, 42%); }
          #bnrPersonalWelcomeOverlay:after { transform: translate(48%, -48%); border-color: rgba(217,164,65,.10); }
          .bnr-personal-welcome-inner {
            position: relative; z-index: 1; width: min(100%, 440px); text-align: center;
            display: flex; flex-direction: column; align-items: center;
          }
          .bnr-personal-welcome-logo {
            width: 92px; height: 92px; object-fit: contain; display: block; margin: 0 0 14px;
            filter: drop-shadow(0 5px 18px rgba(217,164,65,.16));
          }
          .bnr-personal-welcome-brand {
            color: #F7E7C1; font: 600 11px/1.4 'Cinzel', Georgia, serif;
            letter-spacing: 2.2px; margin: 0 0 54px; text-transform: uppercase;
          }
          .bnr-personal-welcome-greeting {
            color: #F4F1EA; font: italic 500 clamp(25px, 6vw, 34px)/1.25 Georgia, 'Times New Roman', serif;
            opacity: 0; transform: translateY(8px); animation: bnrWelcomeGreetingIn .65s ease .12s forwards;
            margin: 0 0 22px;
          }
          .bnr-personal-welcome-name {
            display: flex; justify-content: center; flex-wrap: wrap; gap: .015em;
            color: #E4BD70; font: 700 clamp(38px, 11vw, 58px)/1.08 'Cinzel', Georgia, serif;
            letter-spacing: .075em; text-shadow: 0 2px 16px rgba(217,164,65,.16);
            margin: 0; min-height: 1.12em;
          }
          .bnr-personal-welcome-letter {
            display: inline-block; opacity: 0; transform: translateY(12px);
            animation: bnrWelcomeLetterIn .42s cubic-bezier(.2,.75,.25,1) forwards;
          }
          .bnr-personal-welcome-rule {
            width: min(220px, 62vw); height: 1px; margin: 18px 0 17px;
            background: linear-gradient(90deg, transparent, #D9A441, transparent);
            transform: scaleX(.15); transform-origin: center;
            animation: bnrWelcomeRuleIn .65s ease 1.05s forwards;
          }
          .bnr-personal-welcome-sub {
            color: rgba(239,235,225,.78); font: 500 11px/1.4 'Plus Jakarta Sans', Arial, sans-serif;
            letter-spacing: 3px; text-transform: uppercase; opacity: 0;
            animation: bnrWelcomeGreetingIn .55s ease 1.25s forwards;
          }
          @keyframes bnrWelcomeGreetingIn { to { opacity: 1; transform: translateY(0); } }
          @keyframes bnrWelcomeLetterIn { to { opacity: 1; transform: translateY(0); } }
          @keyframes bnrWelcomeRuleIn { to { transform: scaleX(1); } }
          @media (prefers-reduced-motion: reduce) {
            .bnr-personal-welcome-greeting,.bnr-personal-welcome-letter,.bnr-personal-welcome-rule,.bnr-personal-welcome-sub {
              animation-duration: .01ms !important; animation-delay: 0ms !important; opacity: 1 !important; transform: none !important;
            }
          }
        `;
        document.head.appendChild(style);
        overlay = document.createElement('div');
        overlay.id = 'bnrPersonalWelcomeOverlay';
        overlay.setAttribute('role', 'status');
        overlay.setAttribute('aria-live', 'polite');
        const inner = document.createElement('div');
        inner.className = 'bnr-personal-welcome-inner';
        const logo = document.createElement('img');
        logo.className = 'bnr-personal-welcome-logo';
        logo.src = '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.14_AM_6f200bbe.jpeg';
        logo.alt = 'Bombay Nest Realities';
        const brand = document.createElement('div');
        brand.className = 'bnr-personal-welcome-brand';
        brand.textContent = 'Bombay Nest Realities';
        const greeting = document.createElement('div');
        greeting.className = 'bnr-personal-welcome-greeting';
        greeting.id = 'bnrPersonalWelcomeGreeting';
        const name = document.createElement('div');
        name.className = 'bnr-personal-welcome-name';
        name.id = 'bnrPersonalWelcomeName';
        const rule = document.createElement('div');
        rule.className = 'bnr-personal-welcome-rule';
        const sub = document.createElement('div');
        sub.className = 'bnr-personal-welcome-sub';
        sub.textContent = 'Welcome Back';
        inner.append(logo, brand, greeting, name, rule, sub);
        overlay.appendChild(inner);
        document.body.appendChild(overlay);
      }

      if (welcomeTimer) { clearTimeout(welcomeTimer); welcomeTimer = null; }
      const hour = Number(new Intl.DateTimeFormat('en-IN', {
        hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata'
      }).format(new Date()));
      const greetingText = hour < 12 ? 'Good Morning' : (hour < 17 ? 'Good Afternoon' : 'Good Evening');
      const greetingEl = document.getElementById('bnrPersonalWelcomeGreeting');
      const nameEl = document.getElementById('bnrPersonalWelcomeName');
      if (greetingEl) greetingEl.textContent = greetingText;
      if (nameEl) {
        nameEl.textContent = '';
        Array.from(String(displayName || 'Welcome').trim()).forEach(function (letter, index) {
          const span = document.createElement('span');
          span.className = 'bnr-personal-welcome-letter';
          span.textContent = letter === ' ' ? '\u00A0' : letter.toUpperCase();
          span.style.animationDelay = (0.28 + index * 0.11) + 's';
          nameEl.appendChild(span);
        });
      }
      overlay.style.display = 'flex';
      requestAnimationFrame(function () { overlay.classList.add('is-visible'); });
      welcomeTimer = setTimeout(function () {
        overlay.classList.remove('is-visible');
        setTimeout(function () { overlay.style.display = 'none'; }, 380);
      }, 5000);
    } catch (e) {
      console.warn('BNR welcome screen fallback:', e);
    }
  }

  window.showBnrPersonalWelcome = showBnrPersonalWelcome;

  window.dismissBnrLuxuryLoginIntro = function () {
    if (welcomeTimer) { clearTimeout(welcomeTimer); welcomeTimer = null; }
    const welcomeOverlay = document.getElementById('bnrPersonalWelcomeOverlay');
    if (welcomeOverlay) { welcomeOverlay.classList.remove('is-visible'); welcomeOverlay.style.display = 'none'; }
    try {
      introCompleted = true;
      audioStartedForCurrentIntro = false;
      if (introFallbackTimer) {
        clearTimeout(introFallbackTimer);
        introFallbackTimer = null;
      }
      stopCinematicAudio();
      const overlay = document.getElementById('bnrLoginIntroOverlay');
      const video = document.getElementById('bnrLoginIntroVideo');
      if (video) {
        try {
          video.onplaying = null;
          video.onended = null;
          video.onerror = null;
          video.pause();
        } catch (e) {}
      }
      if (overlay) {
        overlay.classList.remove('bnr-intro-visible', 'bnr-intro-fadeout');
        overlay.style.display = 'none';
      }
    } catch (e) {}
  };
})();
