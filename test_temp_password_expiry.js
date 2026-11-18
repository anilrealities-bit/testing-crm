const http = require('http');
const authStore = require('./web/auth_store.js');

async function testTemporaryPasswordExpiryEnforcement() {
  console.log('--- TESTING BACKEND 72-HOUR TEMPORARY PASSWORD EXPIRY ENFORCEMENT ---');

  const accounts = authStore.loadAccounts();

  // 1. Create a mock employee with an expired temporary password (expired 1 hour ago)
  const expiredEmpId = 'BNR-TEST-EXP-01';
  const validTempEmpId = 'BNR-TEST-VAL-02';

  const testTempPass = 'BNR@TestExpire99#';
  const testHash = authStore.hashPassword(testTempPass);

  // Expired: expired 1 hour ago
  const expiredAccount = {
    id: expiredEmpId,
    name: 'Expired Test Employee',
    role: 'SALES_AGENT',
    email: 'expired.test@example.com',
    phone: '+91 98200 99901',
    temporaryPasswordHash: testHash,
    passwordHash: null,
    mustChangePassword: true,
    tempPasswordExpiresAt: Date.now() - (60 * 60 * 1000), // 1 hour in the past!
    status: 'ACTIVE',
    avatar: 'ET',
    createdAt: new Date().toISOString(),
    createdBy: 'BNR-ADM-001'
  };

  // Valid: valid for 72 hours from now
  const validAccount = {
    id: validTempEmpId,
    name: 'Valid Temp Employee',
    role: 'SALES_AGENT',
    email: 'valid.test@example.com',
    phone: '+91 98200 99902',
    temporaryPasswordHash: testHash,
    passwordHash: null,
    mustChangePassword: true,
    tempPasswordExpiresAt: Date.now() + (72 * 60 * 60 * 1000), // 72 hours in future
    status: 'ACTIVE',
    avatar: 'VT',
    createdAt: new Date().toISOString(),
    createdBy: 'BNR-ADM-001'
  };

  // Add mock accounts temporarily to accounts
  const filtered = accounts.filter(a => a.id !== expiredEmpId && a.id !== validTempEmpId);
  filtered.push(expiredAccount, validAccount);
  authStore.saveAccounts(filtered);

  console.log('Created test accounts in auth store:');
  console.log(`  1. ${expiredEmpId}: tempPasswordExpiresAt = ${new Date(expiredAccount.tempPasswordExpiresAt).toISOString()} (EXPIRED)`);
  console.log(`  2. ${validTempEmpId}: tempPasswordExpiresAt = ${new Date(validAccount.tempPasswordExpiresAt).toISOString()} (VALID 72H)`);

  // Direct backend authenticateUser verification
  console.log('\n--- Direct Backend Execution (authStore.authenticateUser) ---');
  const resExpiredDirect = authStore.authenticateUser(expiredEmpId, testTempPass);
  console.log('Expired Account Attempt Result:', resExpiredDirect);

  const resValidDirect = authStore.authenticateUser(validTempEmpId, testTempPass);
  console.log('Valid Account Attempt Result:', resValidDirect);

  // HTTP API Verification (POST /api/auth/login)
  console.log('\n--- HTTP API Execution (POST /api/auth/login) ---');
  function postLogin(id, pass) {
    return new Promise((resolve) => {
      const data = JSON.stringify({ identifier: id, password: pass });
      const req = http.request({
        hostname: 'localhost',
        port: 3000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
      }, (res) => {
        let body = '';
        res.on('data', c => body += c);
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(body) }));
      });
      req.write(data);
      req.end();
    });
  }

  const httpExpired = await postLogin(expiredEmpId, testTempPass);
  console.log(`HTTP Expired Login -> Status: ${httpExpired.status}`, httpExpired.body);

  const httpValid = await postLogin(validTempEmpId, testTempPass);
  console.log(`HTTP Valid Login   -> Status: ${httpValid.status}`, httpValid.body);

  // Cleanup test accounts
  const cleaned = authStore.loadAccounts().filter(a => a.id !== expiredEmpId && a.id !== validTempEmpId);
  authStore.saveAccounts(cleaned);

  // Assertions
  const pass1 = resExpiredDirect.success === false && resExpiredDirect.error.includes('expired');
  const pass2 = resValidDirect.success === true && resValidDirect.user.mustChangePassword === true;
  const pass3 = httpExpired.status === 401 && httpExpired.body.ok === false && httpExpired.body.error.includes('expired');
  const pass4 = httpValid.status === 200 && httpValid.body.ok === true && httpValid.body.mustChangePassword === true;

  if (pass1 && pass2 && pass3 && pass4) {
    console.log('\n✅ EVIDENCE CONFIRMED: 72-hour temporary password expiration is 100% enforced by the backend server and rejects expired passwords at both the store level and HTTP API level.');
  } else {
    console.error('\n❌ FAILED to enforce backend expiration.');
    process.exit(1);
  }
}

testTemporaryPasswordExpiryEnforcement().catch(err => {
  console.error(err);
  process.exit(1);
});
