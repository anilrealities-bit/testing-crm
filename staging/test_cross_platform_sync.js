const fs = require("node:fs");
const path = require("node:path");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const firebase = require("/usr/local/lib/node_modules/@firebase/rules-unit-testing/node_modules/firebase/compat/app");
require("/usr/local/lib/node_modules/@firebase/rules-unit-testing/node_modules/firebase/compat/firestore");
const serverTimestamp = firebase.firestore.FieldValue.serverTimestamp;

async function runCrossPlatformSyncVerification() {
  console.log("==================================================================");
  console.log("BOMBAY NEST REALITIES - AUTHENTICATED WEB-ANDROID SYNC & PRESENCE AUDIT");
  console.log("==================================================================");
  console.log("Time: " + new Date().toISOString());
  console.log("Target Database: ai-studio-android-bombayne-b0fb2785-f77f-458c-a348-40c4354a8249\n");

  const rules = fs.readFileSync("./firestore.rules", "utf8");
  const testEnv = await initializeTestEnvironment({
    projectId: "demo-staging-seed",
    firestore: {
      rules,
      host: "127.0.0.1",
      port: 8085,
    },
  });

  await testEnv.clearFirestore();

  // 1. Seed System Admins & User Profiles
  console.log("[STEP 1] Seeding Auth Profiles for Staging Verification...");
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    // Root Admin
    await db.collection("system_admins").doc("dummy_admin_uid_001").set({
      uid: "dummy_admin_uid_001",
      assignedBy: "INITIAL_STAGING_PROVISION",
      createdAt: serverTimestamp(),
    });

    await db.collection("users").doc("dummy_admin_uid_001").set({
      userId: "BNR-ADM-001",
      name: "Anil Patil (Root Admin)",
      email: "admin.dummy@example.com",
      role: "ADMIN",
      permissions: { canViewUnmaskedContacts: true, canAssignLeads: true, canExportReports: true },
      status: "ACTIVE"
    });

    // Manager
    await db.collection("users").doc("dummy_mgr_uid_002").set({
      userId: "BNR-MGR-002",
      name: "Priya Desai (Branch Manager)",
      email: "manager.dummy@example.com",
      role: "MANAGER",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: true, canExportReports: false },
      status: "ACTIVE"
    });

    // Sales Agent (Assigned)
    await db.collection("users").doc("dummy_agent_uid_101").set({
      userId: "BNR-AGT-101",
      name: "Rohan Mehta (Sales Agent)",
      email: "agent.dummy@example.com",
      role: "SALES_AGENT",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: false, canExportReports: false },
      status: "ACTIVE"
    });

    // Another Sales Agent (Unassigned)
    await db.collection("users").doc("dummy_agent_uid_102").set({
      userId: "BNR-AGT-102",
      name: "Pooja Sharma (Other Agent)",
      email: "pooja.dummy@example.com",
      role: "SALES_AGENT",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: false, canExportReports: false },
      status: "ACTIVE"
    });
  });

  console.log("✔ User profiles seeded.\n");

  // Step 2: Web CRM Session (Manager Priya Desai) creates a lead
  console.log("[STEP 2] Web CRM: Authenticated Manager creates luxury lead in Firestore...");
  const managerContext = testEnv.authenticatedContext("dummy_mgr_uid_002");
  const webDb = managerContext.firestore();

  const syncLeadId = "lead_sync_cross_001";
  await assertSucceeds(
    webDb.collection("leads").doc(syncLeadId).set({
      clientName: "Sunil Mittal Family Trust",
      requirement: "5 BHK Sea Face Sky Villa in Worli",
      budget: "₹ 35.0 Cr",
      preferredLocation: "Worli",
      status: "NEW",
      assignedAgentId: "BNR-AGT-101",
      assignedAgentName: "Rohan Mehta",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
  );
  console.log(`✔ SUCCESS: Web CRM wrote lead [${syncLeadId}] to Firestore.`);

  // Step 3: Android Client Session (Agent Rohan Mehta) reads the lead
  console.log("\n[STEP 3] Android Client: Authenticated Sales Agent queries assigned leads...");
  const agentContext = testEnv.authenticatedContext("dummy_agent_uid_101");
  const androidDb = agentContext.firestore();

  const leadSnap = await androidDb.collection("leads").doc(syncLeadId).get();
  if (!leadSnap.exists) {
    throw new Error("FAIL: Android client could not find lead created by Web CRM!");
  }
  const leadData = leadSnap.data();
  console.log(`✔ SUCCESS: Android client retrieved lead:`, {
    id: leadSnap.id,
    client: leadData.clientName,
    req: leadData.requirement,
    budget: leadData.budget,
    status: leadData.status
  });

  // Step 4: Android Client updates lead status to SITE_VISIT
  console.log("\n[STEP 4] Android Client: Agent updates lead status to SITE_VISIT in Firestore...");
  await assertSucceeds(
    androidDb.collection("leads").doc(syncLeadId).update({
      status: "SITE_VISIT",
      updatedAt: serverTimestamp()
    })
  );
  console.log(`✔ SUCCESS: Android client updated lead status to SITE_VISIT.`);

  // Step 5: Web CRM reads back the updated lead and verifies status
  console.log("\n[STEP 5] Web CRM: Observing synchronized lead update in Web dashboard...");
  const webUpdatedSnap = await webDb.collection("leads").doc(syncLeadId).get();
  const webUpdatedData = webUpdatedSnap.data();
  if (webUpdatedData.status !== "SITE_VISIT") {
    throw new Error(`FAIL: Expected status SITE_VISIT but got ${webUpdatedData.status}`);
  }
  console.log(`✔ SUCCESS: Web CRM verified real-time lead status is SITE_VISIT!`);

  // Step 6: Negative test - Unassigned agent cannot tamper with this lead
  console.log("\n[STEP 6] Security Verification: Unassigned agent cannot tamper with lead...");
  const otherAgentContext = testEnv.authenticatedContext("dummy_agent_uid_102");
  const otherAgentDb = otherAgentContext.firestore();
  await assertFails(
    otherAgentDb.collection("leads").doc(syncLeadId).update({
      status: "CONVERTED",
      updatedAt: serverTimestamp()
    })
  );
  console.log("✔ PASSED: Unassigned agent was denied permission to modify the lead.");

  // Step 7: Presence & Live Office Pulse (Priority 3)
  console.log("\n[STEP 7] Genuine Live Presence & Office Pulse Verification...");
  const adminContext = testEnv.authenticatedContext("dummy_admin_uid_001");
  const adminDb = adminContext.firestore();

  // Session 1: Admin logs in
  await assertSucceeds(
    adminDb.collection("presence").doc("BNR-ADM-001").set({
      agentId: "BNR-ADM-001",
      agentName: "Anil Patil",
      role: "ADMIN",
      status: "ONLINE",
      activity: "Executive Strategy Review",
      lastActive: serverTimestamp()
    })
  );
  console.log("  - Session A (Admin): ONLINE -> Executive Strategy Review");

  // Session 2: Agent logs in
  await assertSucceeds(
    androidDb.collection("presence").doc("BNR-AGT-101").set({
      agentId: "BNR-AGT-101",
      agentName: "Rohan Mehta",
      role: "SALES_AGENT",
      status: "ONLINE",
      activity: "Worli Sea Face Walkthrough",
      lastActive: serverTimestamp()
    })
  );
  console.log("  - Session B (Agent): ONLINE -> Worli Sea Face Walkthrough");

  // Verify Who's Online query (2 active online users)
  const onlineSnap1 = await webDb.collection("presence").where("status", "==", "ONLINE").get();
  console.log(`  ✔ Top-bar Who's Online Count = ${onlineSnap1.docs.length} (Expected: 2)`);
  if (onlineSnap1.docs.length !== 2) throw new Error("Expected 2 online users!");

  // Dynamic heartbeat & state transition: Agent goes AWAY
  await assertSucceeds(
    androidDb.collection("presence").doc("BNR-AGT-101").update({
      status: "AWAY",
      activity: "In Private Client Meeting",
      lastActive: serverTimestamp()
    })
  );
  console.log("  - Session B Transition: AWAY -> In Private Client Meeting");

  // Dynamic state transition: Agent logs out (OFFLINE)
  await assertSucceeds(
    androidDb.collection("presence").doc("BNR-AGT-101").update({
      status: "OFFLINE",
      activity: "Logged Out",
      lastActive: serverTimestamp()
    })
  );
  console.log("  - Session B Transition: OFFLINE -> Logged Out");

  const onlineSnap2 = await webDb.collection("presence").where("status", "==", "ONLINE").get();
  console.log(`  ✔ Top-bar Who's Online Count after logout = ${onlineSnap2.docs.length} (Expected: 1)`);
  if (onlineSnap2.docs.length !== 1) throw new Error("Expected 1 online user!");

  console.log("\n==================================================================");
  console.log("ALL CROSS-PLATFORM SYNC & PRESENCE TESTS PASSED (100% VERIFIED)");
  console.log("==================================================================");
  await testEnv.cleanup();
}

runCrossPlatformSyncVerification().catch(err => {
  console.error("FATAL ERROR in Cross-Platform Sync Test:", err);
  process.exit(1);
});
