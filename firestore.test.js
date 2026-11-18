const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

// Import FieldValue.serverTimestamp from bundled firebase dependency
const firebase = require("/usr/local/lib/node_modules/@firebase/rules-unit-testing/node_modules/firebase/compat/app");
require("/usr/local/lib/node_modules/@firebase/rules-unit-testing/node_modules/firebase/compat/firestore");
const serverTimestamp = firebase.firestore.FieldValue.serverTimestamp;

let testEnv;
const PROJECT_ID = "demo-no-project";

// UIDs for all roles:
const ROOT_ADMIN_UID = "root_admin_anil_uid";           // In system_admins + users (role: ADMIN)
const IMPOSTER_ADMIN_UID = "imposter_admin_fake_uid";   // In users (role: ADMIN) but NOT in system_admins
const MANAGER_RESTRICTED_UID = "manager_priya_uid";     // Manager with canViewUnmasked: false
const MANAGER_PRIVILEGED_UID = "manager_kunal_uid";     // Manager with canViewUnmasked: true
const STAFF_UID = "staff_sunil_uid";                    // Staff role
const AGENT_ROHAN_UID = "agent_rohan_uid";               // BNR-AGT-101 (canViewUnmasked: false)
const AGENT_POOJA_UID = "agent_pooja_uid";               // BNR-AGT-102 (canViewUnmasked: false)
const AGENT_VIKRAM_UID = "agent_vikram_uid";             // BNR-AGT-103 (canViewUnmasked: true)

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: "127.0.0.1",
      port: 8085,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (!testEnv) return;
  await testEnv.clearFirestore();

  // Seed baseline system admins and user profiles in test environment
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    // 1. Immutable System Admins registry: ONLY root admin is in this table
    await db.collection("system_admins").doc(ROOT_ADMIN_UID).set({
      uid: ROOT_ADMIN_UID,
      assignedBy: "INITIAL_PROVISION",
      createdAt: new Date(),
    });

    // 2. User Profiles
    await db.collection("users").doc(ROOT_ADMIN_UID).set({
      userId: "BNR-ADM-001",
      name: "Anil Patil (Verified Root Admin)",
      email: "anil.patil@bombaynest.com",
      role: "ADMIN",
      permissions: { canViewUnmaskedContacts: true, canAssignLeads: true },
      phone: "+91 9892000580",
      status: "ACTIVE",
    });

    // Imposter has role: 'ADMIN' in users profile but NOT in system_admins
    await db.collection("users").doc(IMPOSTER_ADMIN_UID).set({
      userId: "BNR-AGT-999",
      name: "Imposter (Claims Admin Role)",
      email: "imposter@example.com",
      role: "ADMIN",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: false },
      phone: "+91 9892000999",
      status: "ACTIVE",
    });

    // Restricted Manager: does NOT have canViewUnmaskedContacts
    await db.collection("users").doc(MANAGER_RESTRICTED_UID).set({
      userId: "BNR-MGR-002",
      name: "Priya Desai (Restricted Manager)",
      email: "priya.mgr@bombaynest.com",
      role: "MANAGER",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: true },
      phone: "+91 9820011222",
      status: "ACTIVE",
    });

    // Privileged Manager: explicitly granted canViewUnmaskedContacts by Admin
    await db.collection("users").doc(MANAGER_PRIVILEGED_UID).set({
      userId: "BNR-MGR-003",
      name: "Kunal Shah (Privileged Manager)",
      email: "kunal.mgr@bombaynest.com",
      role: "MANAGER",
      permissions: { canViewUnmaskedContacts: true, canAssignLeads: true },
      phone: "+91 9820011333",
      status: "ACTIVE",
    });

    await db.collection("users").doc(STAFF_UID).set({
      userId: "BNR-STF-004",
      name: "Sunil Kadam (Staff)",
      email: "sunil.staff@bombaynest.com",
      role: "STAFF",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: false },
      phone: "+91 9820033444",
      status: "ACTIVE",
    });

    await db.collection("users").doc(AGENT_ROHAN_UID).set({
      userId: "BNR-AGT-101",
      name: "Rohan Mehta (Agent 1)",
      email: "rohan.agent@bombaynest.com",
      role: "SALES_AGENT",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: false },
      phone: "+91 9820112233",
      status: "ACTIVE",
    });

    await db.collection("users").doc(AGENT_POOJA_UID).set({
      userId: "BNR-AGT-102",
      name: "Pooja Sharma (Agent 2)",
      email: "pooja.agent@bombaynest.com",
      role: "SALES_AGENT",
      permissions: { canViewUnmaskedContacts: false, canAssignLeads: false },
      phone: "+91 9833445566",
      status: "ACTIVE",
    });

    await db.collection("users").doc(AGENT_VIKRAM_UID).set({
      userId: "BNR-AGT-103",
      name: "Vikram Singhania (VIP Agent)",
      email: "vikram.agent@bombaynest.com",
      role: "SALES_AGENT",
      permissions: { canViewUnmaskedContacts: true, canAssignLeads: false },
      phone: "+91 9811223344",
      status: "ACTIVE",
    });

    // 3. Properties & Contacts Vault
    await db.collection("properties").doc("prop_101").set({
      title: "Raheja Artesia Sea-Facing Sky Villa",
      category: "OUTRIGHT",
      propertyType: "4 BHK Luxury Apartment",
      location: "Worli",
      exactBuildingName: "Raheja Artesia",
      carpetAreaSqFt: 3850,
      configuration: "4 BHK",
      rentOrSalePrice: 245000000,
      availabilityStatus: "AVAILABLE",
      assignedAgentId: "BNR-AGT-101",
    });

    await db.collection("property_contacts").doc("prop_101").set({
      ownerName: "Harshvardhan Goenka",
      ownerContact: "+91 9820011223",
      brokerName: "Direct Mandate",
      brokerContact: "",
    });

    // 4. Leads & Lead Contacts Vault
    await db.collection("leads").doc("lead_rohan").set({
      clientName: "Rajesh J.",
      requirement: "4 BHK Worli sea-facing",
      propertyCategory: "OUTRIGHT",
      preferredLocation: "Worli",
      budget: 250000000,
      configuration: "4 BHK",
      leadSource: "HNI Referral",
      assignedAgentId: "BNR-AGT-101",
      assignedAgentName: "Rohan Mehta",
      status: "SITE_VISIT",
      nextFollowUpDate: new Date(),
      lastAgentUpdateAt: new Date(),
      updatedAt: new Date(),
    });

    await db.collection("lead_contacts").doc("lead_rohan").set({
      leadId: "lead_rohan",
      clientMobileNumber: "+91 9820055443",
      clientEmail: "rajesh.j@example.com",
      assignedAgentId: "BNR-AGT-101",
    });

    await db.collection("leads").doc("lead_pooja").set({
      clientName: "Natasha G.",
      requirement: "3 BHK Lower Parel",
      propertyCategory: "LEASING",
      preferredLocation: "Lower Parel",
      budget: 400000,
      configuration: "3 BHK",
      leadSource: "Portal",
      assignedAgentId: "BNR-AGT-102",
      assignedAgentName: "Pooja Sharma",
      status: "NEGOTIATION",
      nextFollowUpDate: new Date(),
      lastAgentUpdateAt: new Date(),
      updatedAt: new Date(),
    });

    await db.collection("lead_contacts").doc("lead_pooja").set({
      leadId: "lead_pooja",
      clientMobileNumber: "+91 9820987654",
      clientEmail: "natasha.g@example.com",
      assignedAgentId: "BNR-AGT-102",
    });

    await db.collection("leads").doc("lead_vikram").set({
      clientName: "Aditya S.",
      requirement: "5 BHK Penthouse",
      propertyCategory: "OUTRIGHT",
      preferredLocation: "Worli",
      budget: 500000000,
      configuration: "5 BHK",
      leadSource: "Direct",
      assignedAgentId: "BNR-AGT-103",
      assignedAgentName: "Vikram Singhania",
      status: "INTERESTED",
      nextFollowUpDate: new Date(),
      lastAgentUpdateAt: new Date(),
      updatedAt: new Date(),
    });

    await db.collection("lead_contacts").doc("lead_vikram").set({
      leadId: "lead_vikram",
      clientMobileNumber: "+91 9811998877",
      clientEmail: "aditya.s@example.com",
      assignedAgentId: "BNR-AGT-103",
    });
  });
});

// ==========================================
// TEST SUITE 1: ROOT ADMIN AUTHORITY BINDING
// ==========================================
test("T-01 [ROOT ADMIN]: Verified root admin in system_admins CAN delete lead", async () => {
  const adminDb = testEnv.authenticatedContext(ROOT_ADMIN_UID).firestore();
  await assertSucceeds(adminDb.collection("leads").doc("lead_rohan").delete());
});

test("T-02 [ROOT ADMIN]: Imposter with role: ADMIN (not in system_admins) CANNOT delete lead or edit profiles", async () => {
  const imposterDb = testEnv.authenticatedContext(IMPOSTER_ADMIN_UID).firestore();
  // Attempting to delete a lead must fail
  await assertFails(imposterDb.collection("leads").doc("lead_pooja").delete());
  // Attempting to modify user profile must fail
  await assertFails(
    imposterDb.collection("users").doc(AGENT_ROHAN_UID).update({
      role: "ADMIN",
    })
  );
});

// ==========================================
// TEST SUITE 2: LEAST-PRIVILEGE MANAGER CONTACT ACCESS
// ==========================================
test("T-03 [MANAGER PRIVACY]: Restricted Manager (canViewUnmasked: false) CANNOT read property_contacts vault", async () => {
  const mgrDb = testEnv.authenticatedContext(MANAGER_RESTRICTED_UID).firestore();
  await assertFails(mgrDb.collection("property_contacts").doc("prop_101").get());
});

test("T-04 [MANAGER PRIVACY]: Restricted Manager (canViewUnmasked: false) CANNOT read lead_contacts vault", async () => {
  const mgrDb = testEnv.authenticatedContext(MANAGER_RESTRICTED_UID).firestore();
  await assertFails(mgrDb.collection("lead_contacts").doc("lead_rohan").get());
});

test("T-05 [MANAGER PRIVACY]: Privileged Manager (canViewUnmasked: true) CAN read property_contacts and lead_contacts", async () => {
  const privMgrDb = testEnv.authenticatedContext(MANAGER_PRIVILEGED_UID).firestore();
  await assertSucceeds(privMgrDb.collection("property_contacts").doc("prop_101").get());
  await assertSucceeds(privMgrDb.collection("lead_contacts").doc("lead_rohan").get());
});

// ==========================================
// TEST SUITE 3: ALTERNATE QUERIES ON LEAD_CONTACTS
// ==========================================
test("T-06 [COLLECTION QUERY BLOCK]: Agent Rohan CANNOT run collection queries/scans on lead_contacts", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  // List/scan of collection must fail completely
  await assertFails(rohanDb.collection("lead_contacts").get());
});

test("T-07 [COLLECTION QUERY BLOCK]: Restricted Manager CANNOT run collection queries on lead_contacts", async () => {
  const mgrDb = testEnv.authenticatedContext(MANAGER_RESTRICTED_UID).firestore();
  await assertFails(mgrDb.collection("lead_contacts").get());
});

test("T-08 [COLLECTION QUERY BLOCK]: Privileged Manager CAN run collection queries on lead_contacts", async () => {
  const privMgrDb = testEnv.authenticatedContext(MANAGER_PRIVILEGED_UID).firestore();
  await assertSucceeds(privMgrDb.collection("lead_contacts").get());
});

// ==========================================
// TEST SUITE 4: SERVER-AUTHORITATIVE ATTENDANCE TIMESTAMPS
// ==========================================
test("T-09 [ATTENDANCE SERVER TIME]: Clock-in with client-side fabricated timestamp FAILS", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  // Using client Date (e.g. 1 hour ago) must be rejected
  await assertFails(
    rohanDb.collection("attendance").doc("BNR-AGT-101_2026-10-30").set({
      agentId: "BNR-AGT-101",
      dateString: "2026-10-30",
      clockInTime: new Date(Date.now() - 3600000),
      clockOutTime: null,
      workingHoursMinutes: 0,
      status: "ON TIME",
    })
  );
});

test("T-10 [ATTENDANCE SERVER TIME]: Clock-in with serverTimestamp() SUCCEEDS", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  // Using serverTimestamp() matches request.time and succeeds
  await assertSucceeds(
    rohanDb.collection("attendance").doc("BNR-AGT-101_2026-10-30").set({
      agentId: "BNR-AGT-101",
      dateString: "2026-10-30",
      clockInTime: serverTimestamp(),
      clockOutTime: null,
      workingHoursMinutes: 0,
      status: "ON TIME",
    })
  );
});

test("T-11 [ATTENDANCE SERVER TIME]: Clock-out with serverTimestamp() SUCCEEDS", async () => {
  // Pre-seed an active clock-in
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection("attendance").doc("BNR-AGT-101_2026-10-30").set({
      agentId: "BNR-AGT-101",
      dateString: "2026-10-30",
      clockInTime: new Date(Date.now() - 7200000), // 2 hours ago
      clockOutTime: null,
      workingHoursMinutes: 0,
      status: "ON TIME",
    });
  });

  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  // Clock-out using serverTimestamp()
  await assertSucceeds(
    rohanDb.collection("attendance").doc("BNR-AGT-101_2026-10-30").update({
      clockOutTime: serverTimestamp(),
      workingHoursMinutes: 120,
      status: "COMPLETED",
    })
  );
});

test("T-12 [ATTENDANCE SERVER TIME]: Clock-out with client-side fabricated timestamp FAILS", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  await assertFails(
    rohanDb.collection("attendance").doc("BNR-AGT-101_2026-10-30").update({
      clockOutTime: new Date(Date.now() - 100000),
      workingHoursMinutes: 120,
      status: "COMPLETED",
    })
  );
});

// ==========================================
// TEST SUITE 5: CROSS-AGENT LEADS & TAMPERING
// ==========================================
test("T-13 [CROSS-AGENT LEADS]: Agent Rohan CANNOT read Agent Pooja's assigned lead", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  await assertFails(rohanDb.collection("leads").doc("lead_pooja").get());
});

test("T-14 [LEAD TAMPERING]: Agent Rohan CANNOT reassign lead or change client budget", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  await assertFails(
    rohanDb.collection("leads").doc("lead_rohan").update({
      assignedAgentId: "BNR-AGT-102",
    })
  );
  await assertFails(
    rohanDb.collection("leads").doc("lead_rohan").update({
      budget: 999999999,
    })
  );
});

test("T-15 [APPEND-ONLY COMMENTS]: Agent Rohan CAN create activity comment but CANNOT edit or delete", async () => {
  const rohanDb = testEnv.authenticatedContext(AGENT_ROHAN_UID).firestore();
  // Create succeeds
  await assertSucceeds(
    rohanDb.collection("lead_activities").doc("act_101").set({
      leadId: "lead_rohan",
      agentId: "BNR-AGT-101",
      notes: "Follow-up conducted with client.",
      timestamp: new Date(),
    })
  );
  // Update fails
  await assertFails(
    rohanDb.collection("lead_activities").doc("act_101").update({
      notes: "Tampered note",
    })
  );
  // Delete fails
  await assertFails(
    rohanDb.collection("lead_activities").doc("act_101").delete()
  );
});
