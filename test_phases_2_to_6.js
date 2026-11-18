const http = require('http');
const fs = require('fs');
const path = require('path');

function makeRequest(method, endpoint, payload = null, headers = {}, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(`http://localhost:3000${endpoint}`);
    const reqHeaders = { ...headers };
    if (token) {
      reqHeaders['Authorization'] = `Bearer ${token}`;
    }
    let bodyData = null;

    if (payload) {
      bodyData = JSON.stringify(payload);
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(bodyData);
    }

    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: url.pathname + url.search,
      method: method,
      headers: reqHeaders,
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout on ${endpoint}`));
    });

    if (bodyData) req.write(bodyData);
    req.end();
  });
}

async function runVerificationSuite() {
  console.log('================================================================');
  console.log('BOMBAY NEST REALITIES CRM - AUTOMATED VERIFICATION TEST SUITE');
  console.log('================================================================');

  let passed = 0;
  let failed = 0;
  let adminToken = null;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  ✓ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. Health & Server Stability Check
  console.log('\n--- 1. Health & Server Readiness ---');
  try {
    const health = await makeRequest('GET', '/api/health');
    assert(health.status === 200 && health.data.brand === 'Bombay Nest Realities', 'Server responding with Bombay Nest Realities brand');
  } catch (e) {
    assert(false, `Health check failed: ${e.message}`);
  }

  // 2. Inventory Integrity Check (All 104 luxury properties preserved)
  console.log('\n--- 2. Inventory Data Integrity Check ---');
  try {
    const { BNR_INITIAL_104_PROPERTIES } = require('./web/data_properties.js');
    assert(Array.isArray(BNR_INITIAL_104_PROPERTIES) && BNR_INITIAL_104_PROPERTIES.length === 104, `All 104 luxury inventory records preserved (found: ${BNR_INITIAL_104_PROPERTIES.length})`);
  } catch (e) {
    assert(false, `Inventory check failed: ${e.message}`);
  }

  // 3. Phase 6: 3 Login Options (User ID, Email, Mobile)
  console.log('\n--- 3. Phase 6: 3-Option Authentication (User ID, Email, Mobile) ---');
  try {
    // 3a. User ID Login
    const loginId = await makeRequest('POST', '/api/auth/login', {
      identifier: 'BNR-ADM-001',
      password: 'Admin@BombayNest2026'
    });
    if (loginId.data && loginId.data.token) {
      adminToken = loginId.data.token;
    }
    assert(loginId.status === 200 && loginId.data.ok === true && loginId.data.user.id === 'BNR-ADM-001', 'Option A: Login with User ID (BNR-ADM-001)');

    // 3b. Registered Email Login
    const loginEmail = await makeRequest('POST', '/api/auth/login', {
      identifier: 'anilrealities@gmail.com',
      password: 'Admin@BombayNest2026'
    });
    assert(loginEmail.status === 200 && loginEmail.data.ok === true && loginEmail.data.user.email === 'anilrealities@gmail.com', 'Option B: Login with Registered Email (anilrealities@gmail.com)');

    // 3c. Registered Mobile Login
    const loginMobile = await makeRequest('POST', '/api/auth/login', {
      identifier: '+91 98200 11001',
      password: 'Admin@BombayNest2026'
    });
    assert(loginMobile.status === 200 && loginMobile.data.ok === true && loginMobile.data.user.phone.includes('98200 11001'), 'Option C: Login with Registered Mobile (+91 98200 11001)');

    // 3d. Invalid credentials rejection
    const invalidLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: 'BNR-ADM-001',
      password: 'WrongPassword123'
    });
    assert(invalidLogin.status === 401 && invalidLogin.data.ok === false, 'Invalid credentials properly rejected with 401 and error message');
  } catch (e) {
    assert(false, `Phase 6 login options failed: ${e.message}`);
  }

  // 4. Phase 2: Admin-Controlled Employee Signup
  console.log('\n--- 4. Phase 2: Admin-Controlled Employee Signup & Sequence IDs ---');
  let newMgrId = '';
  let newMgrTempPass = '';
  let newAgtId = '';
  let newAgtTempPass = '';

  try {
    // 4a. Non-Admin attempt rejected (unauthenticated or non-admin session)
    const nonAdminAttempt = await makeRequest('POST', '/api/admin/create-employee', {
      adminRole: 'SALES_AGENT',
      name: 'Intruder',
      role: 'MANAGER',
      email: 'intruder@test.com',
      phone: '9820099999'
    });
    assert((nonAdminAttempt.status === 401 || nonAdminAttempt.status === 403 || nonAdminAttempt.status === 400) && nonAdminAttempt.data.ok === false, 'Non-Admin cannot create employee account (Privilege Check passed)');

    // 4b. Admin creates Manager (Auto Sequence BNR-MGR-00X)
    const testStamp = Date.now().toString().slice(-4);
    const mgrRes = await makeRequest('POST', '/api/admin/create-employee', {
      adminRole: 'ADMIN',
      name: `Kunal Singhania ${testStamp}`,
      role: 'MANAGER',
      email: `kunal.${testStamp}@example.com`,
      phone: `+91 98200 ${testStamp}1`
    }, {}, adminToken);
    newMgrId = mgrRes.data.employee ? mgrRes.data.employee.id : '';
    newMgrTempPass = mgrRes.data.temporaryPassword || '';
    assert(mgrRes.status === 200 && newMgrId.startsWith('BNR-MGR-') && newMgrTempPass.length >= 8, `Admin creates Manager with Sequence ID (${newMgrId}) and 72h Temp Pass`);

    // 4c. Admin creates Associate (Auto Sequence BNR-AGT-1XX)
    const agtRes = await makeRequest('POST', '/api/admin/create-employee', {
      adminRole: 'ADMIN',
      name: `Tanya Roy ${testStamp}`,
      role: 'SALES_AGENT',
      email: `tanya.${testStamp}@example.com`,
      phone: `+91 98200 ${testStamp}2`
    }, {}, adminToken);
    newAgtId = agtRes.data.employee ? agtRes.data.employee.id : '';
    newAgtTempPass = agtRes.data.temporaryPassword || '';
    assert(agtRes.status === 200 && newAgtId.startsWith('BNR-AGT-') && newAgtTempPass.length >= 8, `Admin creates Associate with Sequence ID (${newAgtId}) and 72h Temp Pass`);
  } catch (e) {
    assert(false, `Phase 2 creation failed: ${e.message}`);
  }

  // 5. Phase 3: Admin Email Notification Audit Trail
  console.log('\n--- 5. Phase 3: Admin Email Notification (anilrealities@gmail.com) ---');
  try {
    const inboxRes = await makeRequest('GET', '/api/admin/email-inbox?adminRole=ADMIN', null, {}, adminToken);
    assert(inboxRes.status === 200 && Array.isArray(inboxRes.data.emails), 'Admin inbox audit trail accessible');
    const hasMgrEmail = inboxRes.data.emails.some(m => m.sentTo === 'anilrealities@gmail.com' && m.employeeId === newMgrId);
    assert(hasMgrEmail, `Credentials for ${newMgrId} successfully dispatched to anilrealities@gmail.com`);
  } catch (e) {
    assert(false, `Phase 3 email check failed: ${e.message}`);
  }

  // 6. Phase 4: Mandatory Password Change on First Login
  console.log('\n--- 6. Phase 4: Mandatory Password Change on First Login ---');
  let userToken = null;
  try {
    // 6a. Login with temporary password returns mustChangePassword === true
    const tempLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: newAgtId,
      password: newAgtTempPass
    });
    userToken = tempLogin.data ? tempLogin.data.token : null;
    assert(tempLogin.status === 200 && tempLogin.data.mustChangePassword === true, `First login with temp pass requires password change (mustChangePassword: true)`);

    // 6b. Change temporary password to permanent password
    const newPermanentPass = `Tanya@Worli2026#${Date.now().toString().slice(-4)}`;
    const changeRes = await makeRequest('POST', '/api/auth/change-password', {
      userId: newAgtId,
      currentPassword: newAgtTempPass,
      newPassword: newPermanentPass
    }, {}, userToken);
    assert(changeRes.status === 200 && changeRes.data.ok === true, 'Permanent password updated successfully');

    // 6c. Login with new permanent password returns mustChangePassword === false
    const permLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: newAgtId,
      password: newPermanentPass
    });
    assert(permLogin.status === 200 && permLogin.data.mustChangePassword === false, 'Subsequent login with permanent password granted (mustChangePassword: false)');

    // 6d. Old temporary password is now invalid
    const oldTempLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: newAgtId,
      password: newAgtTempPass
    });
    assert(oldTempLogin.status === 401 && oldTempLogin.data.ok === false, 'Old temporary password properly invalidated');
  } catch (e) {
    assert(false, `Phase 4 password change flow failed: ${e.message}`);
  }

  // 7. Phase 5: Admin-Controlled Forgot Password Request Flow
  console.log('\n--- 7. Phase 5: Admin-Controlled Forgot Password Requests ---');
  try {
    // 7a. Employee submits reset request
    const reqRes = await makeRequest('POST', '/api/auth/forgot-password-request', {
      identifier: newAgtId
    });
    assert(reqRes.status === 200 && reqRes.data.ok === true, `Reset request submitted for ${newAgtId}`);

    // 7b. Admin fetches pending reset requests
    const pendingRes = await makeRequest('GET', '/api/admin/reset-requests?adminRole=ADMIN', null, {}, adminToken);
    const myReq = pendingRes.data.requests ? pendingRes.data.requests.find(r => r.userId === newAgtId && r.status === 'PENDING') : null;
    assert(myReq !== null, `Admin retrieved pending reset request for ${newAgtId}`);

    // 7c. Admin Approves reset request -> generates new temporary password and emails Admin
    if (myReq) {
      const reviewRes = await makeRequest('POST', '/api/admin/review-reset-request', {
        adminRole: 'ADMIN',
        requestId: myReq.requestId,
        action: 'APPROVE'
      }, {}, adminToken);
      assert(reviewRes.status === 200 && reviewRes.data.action === 'APPROVED' && reviewRes.data.temporaryPassword, `Admin approved request, generated new temp pass: ${reviewRes.data.temporaryPassword}`);
      assert(reviewRes.data.emailNotification.sentTo === 'anilrealities@gmail.com', 'Approved credentials dispatched exclusively to anilrealities@gmail.com');
    }
  } catch (e) {
    assert(false, `Phase 5 forgot password flow failed: ${e.message}`);
  }

  console.log('\n================================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================');

  if (failed === 0) {
    console.log('🎉 ALL PHASES (1, 2, 3, 4, 5, 6) VERIFIED AND 100% OPERATIONAL!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runVerificationSuite().catch(err => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});
