const https = require('https');

const API_KEY = "AIzaSyC3SVZsewUXdCE5XOoVgvdNUt8zXI6sk1E";

const DUMMY_ACCOUNTS = [
  { role: "ADMIN", email: "admin.dummy@example.com", password: "AdminPassword123!", name: "Anil Patil (Staging Root)", id: "BNR-ADM-001" },
  { role: "MANAGER", email: "manager.dummy@example.com", password: "ManagerPassword123!", name: "Priya Desai (Staging Mgr)", id: "BNR-MGR-002" },
  { role: "STAFF", email: "staff.dummy@example.com", password: "StaffPassword123!", name: "Sunil Kadam (Staging Staff)", id: "BNR-STF-003" },
  { role: "SALES_AGENT", email: "agent.dummy@example.com", password: "AgentPassword123!", name: "Rohan Mehta (Staging Agent)", id: "BNR-AGT-101" }
];

function apiPost(endpoint, payload) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(payload);
    const options = {
      hostname: 'identitytoolkit.googleapis.com',
      port: 443,
      path: `/v1/${endpoint}?key=${API_KEY}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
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
    req.write(postData);
    req.end();
  });
}

async function run() {
  console.log("==================================================================");
  console.log("BOMBAY NEST REALITIES - STAGING AUTH PROVISIONING CHECK");
  console.log("==================================================================");
  console.log("Project: gen-lang-client-0852514008");
  console.log("Time: " + new Date().toISOString() + "\n");

  // Step 1: Health probe
  console.log("[STEP 1] Testing Identity Toolkit Provider Status...");
  const probe = await apiPost("accounts:signInWithPassword", {
    email: "probe.check@example.com",
    password: "Password123!",
    returnSecureToken: true
  });

  if (probe.data?.error?.message === "PASSWORD_LOGIN_DISABLED") {
    console.log("❌ RESULT: PASSWORD_LOGIN_DISABLED");
    console.log("Details: Email/Password provider is currently DISABLED in project gen-lang-client-0852514008.");
    console.log("Required Action:");
    console.log("  1. Visit: https://console.firebase.google.com/project/gen-lang-client-0852514008/authentication/providers");
    console.log("  2. Click 'Add new provider' -> 'Email/Password'");
    console.log("  3. Toggle 'Enable' -> Click 'Save'");
    process.exit(1);
  } else if (probe.data?.error?.message === "EMAIL_NOT_FOUND" || probe.status === 200) {
    console.log("✔ RESULT: Email/Password provider is ACTIVE and responding.\n");
  } else {
    console.log("Unexpected probe response:", probe);
  }

  // Step 2: Provision dummy accounts
  console.log("[STEP 2] Provisioning 4 Synthetic Staging Accounts...");
  const results = [];
  for (const acc of DUMMY_ACCOUNTS) {
    console.log(`- Registering ${acc.role}: ${acc.email}...`);
    let signupRes = await apiPost("accounts:signUp", {
      email: acc.email,
      password: acc.password,
      returnSecureToken: true
    });

    let uid = signupRes.data?.localId;
    if (!uid && signupRes.data?.error?.message === "EMAIL_EXISTS") {
      console.log(`  Account ${acc.email} already exists. Logging in to fetch UID...`);
      const loginRes = await apiPost("accounts:signInWithPassword", {
        email: acc.email,
        password: acc.password,
        returnSecureToken: true
      });
      uid = loginRes.data?.localId;
    }

    if (uid) {
      console.log(`  ✔ SUCCESS: ${acc.role} provisioned with UID: ${uid}`);
      
      // Step 2b: Test authentication token issuance
      const authTest = await apiPost("accounts:signInWithPassword", {
        email: acc.email,
        password: acc.password,
        returnSecureToken: true
      });
      
      if (authTest.data?.idToken) {
        console.log(`  ✔ TOKEN VERIFIED: Token minted successfully (expires in ${authTest.data.expiresIn}s, valid secure token).`);
      } else {
        console.log(`  ⚠️ TOKEN WARNING: Could not verify token for ${acc.role}`);
      }

      results.push({
        role: acc.role,
        email: acc.email,
        name: acc.name,
        userId: acc.id,
        authUid: uid,
        status: "ACTIVE"
      });
    } else {
      console.log(`  ✖ FAILED to provision ${acc.role}:`, signupRes.data || signupRes);
    }
  }

  // Save to staging_users.json
  const fs = require('fs');
  const path = require('path');
  const outPath = path.resolve(__dirname, '..', 'staging_users.json');
  fs.writeFileSync(outPath, JSON.stringify({
    project: "gen-lang-client-0852514008",
    database: "ai-studio-android-bombayne-b0fb2785-f77f-458c-a348-40c4354a8249",
    provisioned_at: new Date().toISOString(),
    users: results
  }, null, 2));

  console.log("\n==================================================================");
  console.log("SUMMARY OF PROVISIONED STAGING ACCOUNTS (Zero Passwords Exposed):");
  console.log(JSON.stringify(results, null, 2));
  console.log("Saved mapping to staging_users.json");
  console.log("==================================================================");
}

run().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});
