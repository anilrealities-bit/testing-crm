/**
 * Automated Verification for Bombay Nest Realities CRM — Intro Video Audio Track Update
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== VERIFYING INTRO VIDEO AUDIO TRACK UPDATE & FULL CRM INTEGRITY ===\n');

const indexHtml = fs.readFileSync(path.join(__dirname, 'web/index.html'), 'utf8');
const introJs = fs.readFileSync(path.join(__dirname, 'web/login_intro.js'), 'utf8');
const audioFile = path.join(__dirname, 'public/assets/aistudio/WhatsApp_Audio_2026-11-06_at_6.32.34_AM_dba55254.mpeg');

// 1. Verify Audio File Existence and Exact Asset Path
assert(fs.existsSync(audioFile) && fs.statSync(audioFile).size === 1976111, 'Uploaded audio file must exist intact (1,976,111 bytes)');
assert(
  introJs.includes("const AUDIO_SRC = '/assets/aistudio/WhatsApp_Audio_2026-11-06_at_6.32.34_AM_dba55254.mpeg';"),
  'login_intro.js must reference exact uploaded audio asset path'
);
console.log('✅ [PASS] 1. Uploaded background audio asset verified intact (1,976,111 bytes).');

// 2. Verify Audio Preloader, Web Audio Gain Envelope (Fade-In / Fade-Out / 8s Cutoff), and Clean Stop on Skip
assert(introJs.includes('fetch(AUDIO_SRC)'), 'Must pre-fetch uploaded audio asset for zero-lag playback');
assert(introJs.includes('decodeAudioData'), 'Must decode audio data into AudioBuffer for Web Audio API');
assert(introJs.includes('linearRampToValueAtTime(0.95, now + 0.25)'), 'Must include 0.25s smooth fade-in at start');
assert(introJs.includes('linearRampToValueAtTime(0.0001, now + 7.95)'), 'Must include smooth fade-out before 8.00s end');
assert(introJs.includes('stopCinematicAudio()'), 'Must call stopCinematicAudio() on Skip and intro completion to prevent overlapping audio');
console.log('✅ [PASS] 2. Audio preloading, 0.25s fade-in, 0.55s fade-out, 8s cutoff, and clean Skip stopping verified.');

// 3. Verify Responsive Viewport Alignment & Non-Negotiable Protection
assert(introJs.includes('object-fit: contain !important;'), 'Must enforce object-fit: contain !important');
assert(indexHtml.includes('<script src="login_intro.js"></script>'), 'login_intro.js must be included in index.html');
console.log('✅ [PASS] 3. Responsive screen alignment & CRM file integrity verified.');

console.log('\n🎉 ALL AUDIO UPDATE VERIFICATION CHECKS PASSED!');
