const http = require('http');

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

async function runSecurityAuditTests() {
  console.log('================================================================');
  console.log('BOMBAY NEST REALITIES CRM - SECURITY & AUTHORIZATION SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  ✓ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. Unauthenticated Access Protection (Must return 401 Unauthorized)
  console.log('--- 1. Testing Unauthenticated Access Restrictions (401 Unauthorized) ---');

  const protectedAdminEndpoints = [
    { method: 'GET', path: '/api/admin/employees' },
    { method: 'GET', path: '/api/admin/reset-requests?adminRole=ADMIN' },
    { method: 'GET', path: '/api/admin/email-inbox?adminRole=ADMIN' },
    { method: 'GET', path: '/api/admin/gmail/status' },
    { method: 'GET', path: '/api/admin/gmail/auth-url' },
    { method: 'POST', path: '/api/admin/create-employee', payload: { name: 'Test', role: 'STAFF', email: 'test@example.com', phone: '9820011111' } },
    { method: 'POST', path: '/api/admin/review-reset-request', payload: { requestId: 'req_123', action: 'APPROVE' } },
    { method: 'POST', path: '/api/admin/gmail/configure', payload: { clientId: 'test' } },
    { method: 'POST', path: '/api/admin/gmail/test-send', payload: {} }
  ];

  for (const ep of protectedAdminEndpoints) {
    try {
      const res = await makeRequest(ep.method, ep.path, ep.payload);
      assert(res.status === 401 && res.data.ok === false, `Unauthenticated ${ep.method} ${ep.path} rejected with 401 Unauthorized`);
    } catch (e) {
      assert(false, `Unauthenticated ${ep.method} ${ep.path} error: ${e.message}`);
    }
  }

  const protectedTeamEndpoints = [
    { method: 'POST', path: '/api/team/session/login', payload: { device: 'Mobile' } },
    { method: 'POST', path: '/api/team/session/heartbeat', payload: {} },
    { method: 'POST', path: '/api/team/session/logout', payload: {} },
    { method: 'POST', path: '/api/team/activity/log', payload: { title: 'Test Activity' } },
    { method: 'GET', path: '/api/team/employee-profile?targetAgentId=BNR-ADM-001' },
    { method: 'GET', path: '/api/team/overview' },
    { method: 'POST', path: '/api/ai/extract-property', payload: { rawMessage: 'Test Property' } },
    { method: 'POST', path: '/api/ai/bulk-save-properties', payload: { properties: [] } }
  ];

  for (const ep of protectedTeamEndpoints) {
    try {
      const res = await makeRequest(ep.method, ep.path, ep.payload);
      assert(res.status === 401 && res.data.ok === false, `Unauthenticated ${ep.method} ${ep.path} rejected with 401 Unauthorized`);
    } catch (e) {
      assert(false, `Unauthenticated ${ep.method} ${ep.path} error: ${e.message}`);
    }
  }

  // 2. Client Role Spoofing Protection (Must return 403 Forbidden)
  console.log('\n--- 2. Testing Client-Asserted Role Spoofing Defenses (403 Forbidden) ---');

  let adminToken = null;
  let agentToken = null;
  let testAgentId = null;
  let agentAuthHeader = {};

  // First login as Admin to create a fresh test sales agent account
  try {
    const adminLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: 'BNR-ADM-001',
      password: 'Admin@BombayNest2026'
    });
    assert(adminLogin.status === 200 && adminLogin.data.ok === true, 'Root Admin authenticated successfully');
    adminToken = adminLogin.data.token;

    // Create fresh test associate
    const testStamp = Math.floor(100000 + Math.random() * 899999).toString();
    const createRes = await makeRequest('POST', '/api/admin/create-employee', {
      adminRole: 'ADMIN',
      name: `Security Test Agent ${testStamp}`,
      role: 'SALES_AGENT',
      email: `sectest.${testStamp}@example.com`,
      phone: `+91 9820${testStamp}`
    }, {}, adminToken);

    if (!createRes.data || !createRes.data.employee) {
      throw new Error(`Employee creation error: ${JSON.stringify(createRes.data)}`);
    }

    testAgentId = createRes.data.employee.id;
    const testAgentTempPass = createRes.data.temporaryPassword;

    // Login as the test agent
    const agentLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: testAgentId,
      password: testAgentTempPass
    });
    assert(agentLogin.status === 200 && agentLogin.data.ok === true, `Sales Agent (${testAgentId}) authenticated successfully`);
    agentToken = agentLogin.data.token;
    agentAuthHeader = { 'Authorization': `Bearer ${agentToken}` };
  } catch (e) {
    assert(false, `Test agent setup failed: ${e.message}`);
  }

  if (agentToken) {
    const agentAuthHeader = { 'Authorization': `Bearer ${agentToken}` };

    // Attempt Admin endpoint passing client-supplied adminRole: 'ADMIN'
    try {
      const res = await makeRequest('GET', '/api/admin/employees?adminRole=ADMIN', null, agentAuthHeader);
      assert(res.status === 403 && res.data.ok === false, 'Agent trying GET /api/admin/employees rejected with 403 Forbidden (Server checks authenticated session role, not client query parameter)');
    } catch (e) {
      assert(false, `Role spoofing test failed: ${e.message}`);
    }

    try {
      const res = await makeRequest('POST', '/api/admin/create-employee', {
        adminRole: 'ADMIN',
        name: 'Spoofed User',
        role: 'STAFF',
        email: 'spoof@example.com',
        phone: '+91 98200 99999'
      }, agentAuthHeader);
      assert(res.status === 403 && res.data.ok === false, 'Agent trying POST /api/admin/create-employee rejected with 403 Forbidden');
    } catch (e) {
      assert(false, `Role spoofing test failed: ${e.message}`);
    }

    try {
      const res = await makeRequest('GET', '/api/admin/email-inbox?adminRole=ADMIN', null, agentAuthHeader);
      assert(res.status === 403 && res.data.ok === false, 'Agent trying GET /api/admin/email-inbox rejected with 403 Forbidden');
    } catch (e) {
      assert(false, `Role spoofing test failed: ${e.message}`);
    }

    // 3. Employee Private Attendance & Activity Privacy Enforcement
    console.log('\n--- 3. Testing Employee Private Attendance & Activity Privacy ---');

    try {
      // Sales Agent BNR-AGT-101 trying to view Admin BNR-ADM-001 private profile
      const res = await makeRequest('GET', '/api/team/employee-profile?targetAgentId=BNR-ADM-001', null, agentAuthHeader);
      assert(res.status === 403 && res.data.ok === false, 'Agent trying to view Admin private attendance profile rejected with 403 Forbidden');
    } catch (e) {
      assert(false, `Private profile access test failed: ${e.message}`);
    }

    try {
      // Sales Agent BNR-AGT-101 viewing own private profile allowed
      const res = await makeRequest('GET', `/api/team/employee-profile?targetAgentId=${testAgentId}`, null, agentAuthHeader);
      assert(res.status === 200 && res.data.ok === true && res.data.targetAgentId === testAgentId, 'Agent viewing own private profile allowed with 200 OK');
    } catch (e) {
      assert(false, `Own profile access test failed: ${e.message}`);
    }

    // 4. Password Change Identity Protection
    console.log('\n--- 4. Testing Password Change Identity Enforcement ---');

    try {
      // Agent trying to change Admin BNR-ADM-001 password
      const res = await makeRequest('POST', '/api/auth/change-password', {
        userId: 'BNR-ADM-001',
        currentPassword: 'Admin@BombayNest2026',
        newPassword: 'HackedPassword123!'
      }, agentAuthHeader);
      assert(res.status === 403 && res.data.ok === false, 'Agent trying to change another user\'s password rejected with 403 Forbidden');
    } catch (e) {
      assert(false, `Password change identity test failed: ${e.message}`);
    }
  }

  console.log('\n================================================================');
  console.log(`TOTAL SECURITY TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================');

  if (failed === 0) {
    console.log('🛡️ ALL SECURITY & AUTHORIZATION TESTS PASSED 100%! SERVER IS SECURE.');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runSecurityAuditTests().catch(err => {
  console.error('Security test suite uncaught error:', err);
  process.exit(1);
});
