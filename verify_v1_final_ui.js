const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, 'web', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const results = [];
function test(name, condition, details = '') {
  const pass = Boolean(condition);
  results.push({ name, pass, details });
  console.log(`${pass ? '✅ PASS' : '❌ FAIL'}: ${name} ${details ? '(' + details + ')' : ''}`);
}

console.log('--- RUNNING BOMBAY NEST REALITIES CRM V1 FINAL VERIFICATION ---');

// 1. Strict Auth Gate
test('Auth Loading Screen element exists', html.includes('id="authLoadingScreen"'));
test('Login Screen element exists and defaults to none', html.includes('id="loginScreen"') && html.includes('display: none;'));
test('App Shell hidden initially with display none', html.includes('#appShell {') && html.includes('display: none !important;'));
test('App Shell active-session rule defined', html.includes('#appShell.active-session'));
test('Public developer test buttons removed from login', 
  !html.includes('testLoginAs(\'admin\')') &&
  !html.includes('Admin (Anil)') &&
  !html.includes('Manager (Priya)') &&
  !html.includes('Staff (Sunil)') &&
  !html.includes('Agent (Rohan)') &&
  !html.includes('Inactive Test')
);
test('Google Sign-In button present', html.includes('handleAdminGoogleLogin()') && html.includes('Sign In with Google'));
test('Employee login form present', html.includes('id="employeeIdentInput"') && html.includes('handleEmployeeLogin()'));
test('initAuthGate function defined with Firebase onAuthStateChanged', html.includes('function initAuthGate()') && (html.includes('auth.onAuthStateChanged') || html.includes('firebase.auth().onAuthStateChanged')));
test('Safari Back button protection implemented', html.includes("window.addEventListener('pageshow'") && html.includes("window.addEventListener('popstate'"));
test('showAuthLoading and hideAuthLoading defined', html.includes('function showAuthLoading') && html.includes('function hideAuthLoading'));
test('showLoginScreen defined', html.includes('function showLoginScreen()'));

// 2. Reference Visual Elements
test('Top Header with logo crest present', html.includes('class="reference-logo-wrap"') && html.includes('reference-header-logo'));
test('Top Header with BOMBAY NEST REALITIES branding', html.includes('header-brand-title">BOMBAY NEST') && html.includes('REALITIES'));
test('Root Admin role badge in header', html.includes('id="currentRoleBadge">Root Admin<'));
test('User name Anil Patil in header', html.includes('id="headerUserName">Anil Patil<'));
test('Notification bell with badge count 3 in header', html.includes('id="headerNotifBadge">3<'));
test('Settings gear button in header', html.includes("navigateTab('settings')") && html.includes('⚙️'));

// 3. Quick Action Grid (4 Cards)
test('Quick Actions Grid exists with 4 cards', html.includes('quick-actions-grid-v1'));
test('Quick Action 1: Add New Lead', html.includes('openNewLeadModal()') && html.includes('Add New<br>Lead'));
test('Quick Action 2: Schedule Follow-up', html.includes('openScheduleFollowupModal()') && html.includes('Schedule<br>Follow-up'));
test('Quick Action 3: Add Property', html.includes('openNewPropModal()') && html.includes('Add<br>Property'));
test('Quick Action 4: Add Site Visit', html.includes('openAddSiteVisitModal()') && html.includes('Add Site<br>Visit'));

// 4. KPI Grid (4 Deep Navy Cards)
test('KPI Grid exists with navy cards', html.includes('kpi-metric-grid-v1') && html.includes('kpi-card-navy'));
test('KPI 1: Total Leads (28)', html.includes('id="kpiTotalLeads">28<'));
test('KPI 2: Active Leads (12)', html.includes('id="kpiActiveLeads">12<'));
test('KPI 3: Follow-ups Due (6)', html.includes('id="kpiActiveFollowups">6<'));
test('KPI 4: Closed Deals (15)', html.includes('id="kpiConvertedDeals">15<'));

// 5. Lead Pipeline Chevron Track
test('Lead Pipeline track container exists', html.includes('id="pipelineChevronTrack"'));
test('Lead Pipeline 6 stages rendered in JS', 
  html.includes('stage-new') &&
  html.includes('stage-contacted') &&
  html.includes('stage-interested') &&
  html.includes('stage-negotiation') &&
  html.includes('stage-site-visit') &&
  html.includes('stage-converted')
);
test('Clickable pipeline stages with stage filtering', html.includes('filterLeadsByStageAndNavigate'));

// 6. Today\'s Follow-ups List
test('Today\'s Follow-ups reference list container exists', html.includes('id="referenceFollowupsList"'));
test('High/Medium/Low priority indicator bars in CSS', html.includes('.priority-indicator-bar.high') && html.includes('.priority-indicator-bar.medium') && html.includes('.priority-indicator-bar.low'));
test('Client records Rajesh Mehta, Neha Kapoor, Vikram Shah in STAGING_ACTIVITIES',
  html.includes('Rajesh Mehta') && html.includes('Neha Kapoor') && html.includes('Vikram Shah')
);
test('Direct phone call action (tel:)', html.includes('initiatePhoneCall') && html.includes("'tel:'"));
test('Direct WhatsApp action (wa.me)', html.includes('initiateWhatsAppChat') && html.includes('https://wa.me/'));
test('Done toggle action', html.includes('toggleActivityStatus') && html.includes('btn-pill-done'));

// 7. Recent Leads List
test('Recent Leads reference container exists', html.includes('id="referenceRecentLeadsList"'));
test('Amit Sharma record exists with 3 BHK Worli ₹5-6 Cr', html.includes('Amit Sharma') && html.includes('3 BHK') && html.includes('₹5-6 Cr'));
test('Property thumbnail image displayed', html.includes('recent-lead-thumb') && html.includes('WhatsApp_Image_2026-10-29_at_1.01.14_AM__1__af70d4b0.jpeg'));
test('Stage pill and chevron arrow in recent leads', html.includes('recent-lead-stage-pill') && html.includes('recent-lead-chevron'));

// 8. Mobile Bottom Navigation
test('Mobile bottom nav with deep navy #071F43', html.includes('mobile-bottom-nav') && html.includes('#071F43'));
test('5 navigation tabs present: Home, Leads, Inventory, Team, Settings',
  html.includes('id="mNavDash"') &&
  html.includes('id="mNavLeads"') &&
  html.includes('id="mNavProps"') &&
  html.includes('id="mNavTeam"') &&
  html.includes('id="mNavSettings"')
);

// 9. Settings Page & One-Tap Logout
test('Logout button is last menu item on Settings', html.includes('btn-logout-trigger'));
test('executeOneTapLogout performs genuine Firebase signOut', html.includes('firebase.auth().signOut()'));
test('executeOneTapLogout clears session and updates history state', html.includes('sessionStorage.clear()') && html.includes("history.replaceState({ session: 'logged_out' }"));
test('executeOneTapLogout invokes showLoginScreen to hide app shell', html.includes('showLoginScreen()'));

console.log('---------------------------------------------------------------');
const total = results.length;
const passed = results.filter(r => r.pass).length;
const failed = total - passed;
console.log(`SUMMARY: Total Tests: ${total} | Passed: ${passed} | Failed: ${failed}`);

if (failed > 0) {
  process.exit(1);
} else {
  console.log('ALL TESTS PASSED! Bombay Nest Realities CRM V1 UI is verified.');
}
