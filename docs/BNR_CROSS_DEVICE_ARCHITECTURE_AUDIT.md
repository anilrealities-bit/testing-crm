# BNR Cross-Device Architecture Audit — Initial Findings

**Branch:** MASTER  
**Scope:** Initial repository inspection for iPhone, Android, tablet, and desktop parity  
**Status:** AUDIT IN PROGRESS — NO APPLICATION CODE CHANGED

## Confirmed findings

### 1. Web and Android currently use different persistence paths

- The web CRM uses the Node server and its authenticated API routes. Employee authentication has a durable Supabase-backed path when configured, with a local JSON fallback path in the auth store.
- The web property inventory store persists to a server-side JSON file and initializes from the verified 104-property baseline.
- The Android repository uses a local Room database. Its `initializePreloadedDataIfEmpty()` method seeds local users, properties, and leads when the local database is empty.
- The Android `CrmDatabase` builder currently uses `fallbackToDestructiveMigration()`, which requires a migration-safety review before any schema change.

**Impact:** The repository does not yet demonstrate one authoritative data store for all devices. Do not claim cross-device parity until identity, data ownership, and synchronization are unified and verified.

### 2. Android Firestore sync foundation is incomplete and currently disconnected

File: `app/src/main/java/com/example/data/repository/FirestoreSyncManager.kt`

- `startObservingLeads()` attaches a Firestore listener but only logs the received snapshot size. It does not map remote lead records into Room.
- `updateLeadStatusInFirestore()` starts an asynchronous Firestore update, polls a local Boolean, and returns success without reliably awaiting the Firestore task result.
- `updatePresence()` starts an asynchronous write and returns success before awaiting its completion.
- A search of the current `CrmViewModel.kt` found no references to `FirestoreSyncManager`; integration into the active Android user flow is therefore NOT VERIFIED and appears absent from that ViewModel.

**Impact:** This class is not evidence of functioning end-to-end Android synchronization. Its write results must be awaited, and remote records must be mapped and persisted before it can be relied upon.

### 3. Android has a separate local identity and seed-data path

File: `app/src/main/java/com/example/data/repository/CrmRepository.kt`

- When the local Room user table is empty, the repository inserts local demo accounts and sample business records.
- Android login is handled through the local repository authentication flow in `CrmViewModel.kt`.

**Impact:** Do not assume web account creation, password changes, role changes, or permission updates automatically reach Android. A shared authenticated identity contract is required before enabling production cross-device access.

### 4. Firestore configuration and rules need compatibility review

- Android Firebase configuration targets project `gen-lang-client-0852514008`.
- The Firestore database ID is `ai-studio-android-bombayne-b0fb2785-f77f-458c-a348-40c4354a8249`.
- `firestore.rules` contains its own users, roles, lead access, contact vault, attendance, and presence policy.
- The web server also has server-side session and permission enforcement.

**Impact:** There are two authorization surfaces to reconcile. Do not weaken either ruleset or route the Android app around server-side authorization to make sync appear to work.

## Initial verification matrix

| Area | Status | Evidence / limitation |
|---|---|---|
| Web authenticated API exists | PASS (code inspection only) | Server routes call authenticated-session guards |
| Web inventory has server-side persistence module | PASS (code inspection only) | `property_inventory_store.js` |
| Android has local Room persistence | PASS (code inspection only) | `CrmDatabase` and DAOs |
| Android Firestore listener writes snapshots to Room | FAIL | Listener currently logs snapshots only |
| Android Firestore lead update waits for server result | FAIL | Asynchronous task is not awaited reliably |
| Android Firestore presence write waits for server result | FAIL | Asynchronous task is not awaited |
| Firestore sync manager integrated into active ViewModel | NOT TESTED / NOT FOUND | No references in inspected `CrmViewModel.kt` |
| Web and Android share one identity provider in production | NOT TESTED | Separate auth paths found |
| Cross-device inventory sync | NOT TESTED | No verified end-to-end path found |
| Cross-device attendance sync | NOT TESTED | No verified end-to-end path found |
| Cross-device notifications sync | NOT TESTED | No verified end-to-end path found |
| iPhone Safari / Android / tablet / desktop UI parity | NOT TESTED | Requires device/browser test matrix |

## Safe implementation sequence

1. Define the canonical identity, session, role, and permission contract. Preserve the current web login and temporary-password email workflow.
2. Define canonical server APIs and record schemas for leads, inventory, team, attendance, activities, and notifications. The server must enforce permissions from authenticated identity, not client-supplied role fields.
3. Implement Android repository adapters against those authenticated APIs. Keep Room as a cache/offline layer, not an independent source of truth.
4. Add conflict-safe synchronization, server acknowledgements, retries, idempotency, and explicit offline reconciliation.
5. Remove or gate local demo seeding from any production build only after a safe account/data migration and test plan exists.
6. Add end-to-end contract tests and a release gate, then test actual device/browser combinations.

## Preservation and release constraints

- MASTER remains the only production branch.
- Preserve approved BNR Hero navy-and-gold design, current web login/accounts/permissions, data, intro media, notification and email workflows.
- No destructive database migration or data reset.
- No production Firebase rules weakening or direct exposure of service credentials.
- Maintain the permanent ₹0 constraint; do not introduce paid services or billing.
- This audit document does not certify device parity or authorize a live application release.

**Acceptance principle:** One MASTER, one authoritative identity and data model, equivalent role-authorized workflows on every supported device, and explicit PASS / FAIL / NOT TESTED evidence.
