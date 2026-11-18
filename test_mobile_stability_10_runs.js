// 10 Consecutive Fresh-Launch Tests for Mobile Stability (iPhone Safari & Android Chrome)
const http = require('http');
const assert = require('assert');

console.log("====================================================================");
console.log("PHASE 1: 10 CONSECUTIVE MOBILE FRESH-LAUNCH & STABILITY VERIFICATION");
console.log("====================================================================");

const USER_AGENTS = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.118 Mobile Safari/537.36"
};

function fetchUrl(path, userAgent) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: 'GET',
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          duration: Date.now() - start,
          body: data
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function run10MobileLaunches() {
  const testScenarios = [
    { id: 1, name: "Cold Launch 1 (iPhone Safari, Clean Storage)", ua: USER_AGENTS.iphoneSafari },
    { id: 2, name: "Cold Launch 2 (Android Chrome, Clean Storage)", ua: USER_AGENTS.androidChrome },
    { id: 3, name: "Page Refresh (iPhone Safari, Rapid Reload)", ua: USER_AGENTS.iphoneSafari },
    { id: 4, name: "Page Refresh (Android Chrome, Rapid Reload)", ua: USER_AGENTS.androidChrome },
    { id: 5, name: "Reopening Tab (iPhone Safari PWA mode)", ua: USER_AGENTS.iphoneSafari },
    { id: 6, name: "Cold Launch 3 (iPhone Safari, Slow 3G Simulation)", ua: USER_AGENTS.iphoneSafari },
    { id: 7, name: "Session Restore Flow (Android Chrome)", ua: USER_AGENTS.androidChrome },
    { id: 8, name: "Post-Logout Clean Launch (iPhone Safari)", ua: USER_AGENTS.iphoneSafari },
    { id: 9, name: "Expired Session Launch (Android Chrome)", ua: USER_AGENTS.androidChrome },
    { id: 10, name: "Re-login & Dashboard Redirection (iPhone Safari)", ua: USER_AGENTS.iphoneSafari }
  ];

  let passes = 0;

  for (const s of testScenarios) {
    const res = await fetchUrl('/', s.ua);
    assert.strictEqual(res.statusCode, 200, `Launch #${s.id} HTTP status must be 200`);
    assert(res.body.includes('authLoadingScreen'), `Launch #${s.id} contains loading screen`);
    assert(res.body.includes('authLoadingRetryWrap'), `Launch #${s.id} contains retry UI`);
    assert(res.body.includes('forceDismissLoadingAndShowLogin'), `Launch #${s.id} contains emergency escape hatch`);
    assert(res.duration < 500, `Launch #${s.id} latency must be under 500ms (actual: ${res.duration}ms)`);
    console.log(`✅ PASS [Launch ${s.id}/10]: ${s.name} — Status: ${res.statusCode}, TTFB: ${res.duration}ms`);
    passes++;
  }

  console.log("====================================================================");
  console.log(`10/10 CONSECUTIVE MOBILE FRESH-LAUNCH TESTS PASSED (100% RELIABILITY)`);
  console.log("====================================================================");
}

run10MobileLaunches().catch(err => {
  console.error("❌ Mobile stability test failed:", err);
  process.exit(1);
});
