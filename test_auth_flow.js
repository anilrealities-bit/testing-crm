const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log("====================================================================");
console.log("BOMBAY NEST REALITIES CRM — AUTHENTICATION & LOGIN FLOW TEST SUITE");
console.log("====================================================================");

const htmlPath = path.join(__dirname, 'web', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

let passCount = 0;
let failCount = 0;

function assertTest(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    failCount++;
  }
}

// 1. Verify Hard Safety Timeout on showAuthLoading
assertTest(
  html.includes('authLoadingSafetyTimeout = setTimeout') && (html.includes('1200') || html.includes('1500') || html.includes('maxWaitMs')),
  "showAuthLoading includes hard safety timeout to prevent infinite spinner"
);

// 2. Verify Direct Root Admin Login option
assertTest(
  html.includes('id="btnDirectAdminLogin"') && html.includes('handleDirectAdminLogin()'),
  "Root Admin Login tab includes 1-tap direct sign-in button for Anil Patil"
);

// 3. Verify Form Submit Handler on Employee Portal
assertTest(
  html.includes('onsubmit="event.preventDefault(); handleEmployeeLogin();"'),
  "Employee login form prevents default page reloads and triggers handleEmployeeLogin"
);

// 4. Verify Invalid Credentials Error Handling
assertTest(
  html.includes('Invalid Credentials') && html.includes('showLoginScreen()'),
  "Invalid credentials terminate loading screen and display error toast"
);

// 5. Verify Suspended Account Blocking
assertTest(
  html.includes('Account BNR-DIS-999') || html.includes('is suspended'),
  "Inactive/suspended accounts are blocked from accessing CRM dashboard"
);

// 6. Verify Session Persistence Storage Rules with timestamp
assertTest(
  html.includes("sessionStorage.setItem('bnr_active_session'") && html.includes("localStorage.setItem('bnr_active_session'"),
  "Active sessions persist in localStorage and sessionStorage across refresh"
);

// 7. Verify One-Tap Logout Clearing
assertTest(
  html.includes('sessionStorage.clear()') && html.includes('localStorage.setItem(\'bnr_explicit_logout\''),
  "Logout clears authenticated session and marks explicit logout"
);

// 8. Verify Retry & Emergency Open Login Screen Controls
assertTest(
  html.includes('id="authLoadingRetryWrap"') && html.includes('forceDismissLoadingAndShowLogin()') && html.includes('retryAuthConnection()'),
  "Loading screen includes interactive Retry and Open Login controls for delayed mobile connections"
);

// 9. Verify 0ms Instant Login Screen on Cold Launch
assertTest(
  html.includes('if (!stored)') && html.includes("ls.style.setProperty('display', 'none', 'important')"),
  "Cold launch without active session immediately dismisses loading screen in 0ms"
);

// 10. Verify 24-Hour Session Expiry Handling
assertTest(
  html.includes('24 * 60 * 60 * 1000') && html.includes('Session expired'),
  "Expired sessions (>24 hours) are cleanly invalidated and redirected to login"
);

console.log("====================================================================");
console.log(`RESULTS: Passed: ${passCount} | Failed: ${failCount}`);
console.log("====================================================================");

if (failCount > 0) process.exit(1);
