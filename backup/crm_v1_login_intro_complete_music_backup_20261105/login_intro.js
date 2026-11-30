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
  function startLuxuryCinematicSoundtrack() {
    stopCinematicAudio();
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      let webAudioStarted = false;

      if (AudioContextClass) {
        if (!sharedAudioCtx) {
          sharedAudioCtx = new AudioContextClass();
        }
        const ctx = sharedAudioCtx;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(function () {});
        }

        // If audio buffer is pre-decoded, use Web Audio API for zero-latency playback & exact gain envelope
        if (preloadedAudioBuffer && ctx.state === 'running') {
          const now = ctx.currentTime + 0.01;
          const masterGain = ctx.createGain();

          // Smooth Fade-In (0.00s -> 0.25s)
          masterGain.gain.setValueAtTime(0.001, now);
          masterGain.gain.linearRampToValueAtTime(0.95, now + 0.25);

          // Smooth Fade-Out before 8.00s end (7.40s -> 7.95s)
          masterGain.gain.setValueAtTime(0.95, now + 7.40);
          masterGain.gain.linearRampToValueAtTime(0.0001, now + 7.95);

          masterGain.connect(ctx.destination);
          activeAudioNodes.push(masterGain);

          const source = ctx.createBufferSource();
          source.buffer = preloadedAudioBuffer;
          source.connect(masterGain);

          // Start at frame 0 and stop naturally at 8.00s
          source.start(now, 0, 8.00);
          activeAudioNodes.push(source);
          webAudioStarted = true;
        }
      }

      // Fallback: HTML5 Audio element if Web Audio buffer decoding is not yet complete or suspended
      if (!webAudioStarted) {
        if (!activeHtmlAudio) {
          activeHtmlAudio = new Audio(AUDIO_SRC);
        }
        activeHtmlAudio.currentTime = 0;
        activeHtmlAudio.volume = 0.95;
        const p = activeHtmlAudio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      }

      return true;
    } catch (e) {
      return false;
    }
  }

  // Keep overlay dimensions synced to exact visible viewport on iPhone Safari/PWA, Android & desktop
  function syncOverlayViewportBounds() {
    try {
      const overlay = document.getElementById('bnrLoginIntroOverlay');
      if (!overlay || overlay.style.display === 'none') return;
      if (window.visualViewport) {
        overlay.style.width = window.visualViewport.width + 'px';
        overlay.style.height = window.visualViewport.height + 'px';
      } else {
        overlay.style.width = window.innerWidth + 'px';
        overlay.style.height = window.innerHeight + 'px';
      }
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
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 100%;
        max-width: 100vw;
        max-height: 100vh;
        max-height: 100dvh;
        padding-top: env(safe-area-inset-top, 0px);
        padding-right: env(safe-area-inset-right, 0px);
        padding-bottom: env(safe-area-inset-bottom, 0px);
        padding-left: env(safe-area-inset-left, 0px);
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
          muted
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

        // Trigger native haptic feedback (where supported) + play synchronized uploaded audio track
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

      // Reset video to 0.00s and ensure original video track is muted so our custom audio replaces it
      const desiredSrc = preloadedBlobUrl || VIDEO_SRC;
      if (video.getAttribute('src') !== desiredSrc && (!video.src || !video.src.endsWith(desiredSrc))) {
        video.src = desiredSrc;
      }
      video.loop = false;
      video.muted = true;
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

  window.dismissBnrLuxuryLoginIntro = function () {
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
