# BNR All-in-One CRM — Structural Completion Roadmap

**Branch:** MASTER  
**Reviewed:** 2026-12-07 (user-approved three-target scope reset)  
**Priority:** Complete the All-in-One CRM structure before micro and mini-micro bug fixing.  
**Current scope-adjusted completion:** 45/100 (locked evidence-weighted baseline for the three supported targets; documentation-only changes do not increase it).  
**Change scope:** Roadmap documentation only. No application code, database schema, or live records changed in this update.


## 0. PERMANENT SCOPE LOCK — USER APPROVED 2026-12-07

This section supersedes older platform references and historical device matrices in this roadmap.

**Only three supported targets count toward All-in-One CRM completion:**
1. iPhone Safari/PWA with an Add to Home Screen icon.
2. Android phone browser/PWA with an Add to Home Screen / Install icon. Android means the shared web/PWA CRM, not a native APK.
3. Laptop/Desktop browser-based CRM workflows.

**Tablet/iPad is permanently excluded from the current project scope:** no tablet-specific development, responsive optimization, acceptance testing, or support work is to be scheduled or counted.

**Native Android development is paused until the three-target All-in-One CRM is complete:** no APK creation/build/signing/distribution, no native Android app development, no Android Studio/Kotlin/Gradle feature work, no Room schema/migration work, and no native-app CI pipeline work. Existing native Android source, history, workflows, and local data must be preserved; this is a pause, not authorization to delete anything. Do not continue the native Android CI pipeline as a CRM deliverable. Android phone support must be delivered through the shared browser/PWA experience.

All future CRM implementation, testing, bug fixing, and completion scoring must be based only on iPhone PWA, Android phone PWA, and laptop/desktop. Maintain the same backend, accounts, role permissions, data, and business workflows across all three. Historical references below to tablet or native Android/Room are records of prior work, not current scope or pending deliverables.

### Locked completion scoring rubric — 100 points total

| Area | Weight | Current verified score | Evidence-based reason |
|---|---:|---:|---|
| Core CRM workflows (leads, inventory, team, attendance, brokers) | 25 | 14 | Major modules exist, but lead source-of-truth and complete end-to-end workflow acceptance remain incomplete |
| Authentication, accounts, and server-enforced roles | 15 | 9 | Server sessions and role foundations exist; full workflow/permission parity across the three PWA targets is not proven |
| Canonical data, persistence, and safe record lifecycle | 20 | 7 | Inventory and supporting tables exist, but canonical lead store is not live-integrated and several active paths remain local/multiple-source |
| Three-target PWA parity and responsive behavior | 15 | 5 | Web/PWA foundation exists; complete iPhone, Android-phone, and laptop/desktop parity is not yet demonstrated |
| Notifications and acknowledgement/escalation | 10 | 4 | Central scheduler/data foundation exists, but delivery failures and full target acceptance remain unresolved |
| Backup, recovery, and safe offline behavior | 10 | 4 | Export/reconciliation foundations exist; a verified full restore and robust offline reconciliation are not established |
| Release, regression, and acceptance evidence | 5 | 2 | CI and preview deployment evidence exist; three-target real-browser acceptance remains pending |
| **TOTAL** | **100** | **45** | **45/100 = 45%** |

The previous 50/100 checkpoint used a broader scope that included native Android implementation work. After the user's scope reset, native-only APK/Room work no longer counts toward CRM completion. This 45/100 score is the new locked baseline for the three in-scope targets. It changes only when a material, in-scope capability passes the required evidence gate; docs-only work, native Android work, CI alone, and deployment alone do not increase the score. Re-score the rubric transparently after each material milestone; never inflate a score to reflect effort or elapsed time.

## 1. Locked execution order

1. Complete core CRM structure and shared workflows.
2. Complete common identity, permissions, and authoritative data ownership across the shared PWA on iPhone, Android phones, and laptop/desktop.
3. Complete cross-device synchronization, safe offline behavior, and recovery.
4. Complete structural integration tests and role-based acceptance.
5. Only after the structure is complete, fix micro and mini-micro UI defects.
6. Run final device/browser verification before staff testing or live release.

Minor spacing, styling, popup polish, and isolated cosmetic defects must not displace unfinished structural work unless they block a core workflow or create a security/data-loss risk.

## 2. Verified structural baseline

| Workstream | Verified current state | Status |
|---|---|---|
| Web authentication | Server-side sessions and Supabase-backed employee credential RPCs exist; local fallback behavior also exists | Partial |
| Android authentication | Server login/session/logout/password-change routes, encrypted bearer-token storage, server session validation, Manager role mapping, and first-login password gate implemented; Android CI passed on commit `2104b174` | Implementation slice complete; live/device acceptance pending |
| Role model | Android now includes Admin, Manager, Associate mapping from server role values; permission parity across all screens still requires acceptance tests | Partial |
| Leads | Main web creation path writes browser-local staging data; canonical server API is isolated from legacy UI | Critical gap |
| Canonical lead storage | Live public schema has no `bnr_leads`; staged DDL exists in MASTER but is not live-applied | Gated |
| Lead assignments/actions | Central assignment, history, action, and tombstone tables exist | Partial; full lead record is not canonical |
| Inventory | Web store uses server-side JSON persistence; live Supabase `properties` table has 104 rows; Android also has Room data | Multiple paths |
| Team / employees | Durable employee/auth RPCs and employee table exist; Android still has a separate local identity path | Partial |
| Attendance | Central attendance table exists (48 rows); Android also has local Room attendance storage | Cross-device parity unverified |
| Employee activities | Central employee activity table exists (75 rows); local mirrors also exist | Partial |
| Broker directory | Supabase broker storage exists (185 rows) with server-side adapter | Web foundation; Android parity unverified |
| Notifications | Central notification table exists (1,534 rows) and push subscription table exists (3 rows) | Web/server foundation; device parity unverified |
| Offline / conflict handling | Android Room remains a separate local store; shared idempotent sync and conflict resolution are not implemented. `CrmDatabase.kt` declares version 2, `exportSchema = false`, and `fallbackToDestructiveMigration()`; no explicit migration is registered in the current builder | Critical data-safety blocker; migration design required before schema changes |
| Device parity | iPhone PWA, Android phone PWA, and laptop/desktop require the same role-authorized workflows and backend; tablet is out of scope | Not verified |

Live table counts are a read-only snapshot from 2026-12-07. They are not a reconciled total across every device and must not be treated as such.

## 3. Highest-priority structural blockers

### P0 — One identity and permission system
- Preserve existing web login, temporary-password email, first-login password change, and account lifecycle.
- Define secure mobile session exchange/refresh/revoke using the same server-side credential verifier.
- Map Admin, Manager, and Associate explicitly on Android; do not collapse Manager into Associate.
- Resolve roles, status, permissions, and ownership from the authenticated server session. Never trust client-supplied role or permission flags.


### Existing backend contract discovered for the first Android slice

The current web server already exposes a reusable session flow; a separate mobile authentication backend is not required for the initial integration:

- `POST /api/auth/login` accepts `identifier`, `password`, and `device`; on success it returns `user`, `token`, `sessionId`, and `mustChangePassword`.
- `GET /api/auth/session` validates the active session.
- `POST /api/auth/logout` revokes the session.
- The shared request-token resolver accepts an `Authorization: Bearer <token>` header as well as the web cookie.
- Android currently calls local `CrmRepository.authenticateUser()`; its `SessionManager` stores user ID and role in ordinary SharedPreferences and does not store a server token.
- Android's current `UserRole` enum has only `ADMIN` and `SALES_AGENT`, so explicit Manager mapping is required.

**Implementation decision and current status:** The Android client now reuses the existing server login/session/revoke/password-change routes, stores the bearer token encrypted with Android Keystore, and obtains the user and role from server responses. The first-login password-change gate is implemented. The startup call that automatically seeded demo users/properties/leads has been removed; the seed helper remains in the repository but is no longer called at startup. Existing Room rows were not deleted. The existing web cookie/login behavior was not intentionally changed. CI passed for the seed-removal commit. Physical-device and live-server acceptance remain pending.

### P0 — One authoritative data backend
- Make server-side records authoritative for leads, properties, employees, attendance, activities, brokers, notifications, and shared business data.
- Treat localStorage and Android Room as cache/offline layers, not competing sources of truth.
- Define stable remote IDs, versions, timestamps, tombstones, idempotency keys, acknowledgements, retries, and conflict behavior.
- Resolve existing web JSON, Supabase, browser-local, Android Room, and legacy Firestore paths before enabling cross-device writes.

### P0 — Canonical leads
- Keep staged `bnr_leads` migration unapplied until reconciliation is reviewed and explicitly approved.
- Preserve existing IDs, custom fields, assignment history, stage actions, deleted IDs, and tombstones.
- Integrate canonical create/edit only after the table exists and reconciliation gates pass.
- Unify assignment/reassignment stage reset, activities, deletion, and restore so central records and UI cannot disagree.
- Never report success if a required authoritative write failed.

### P1 — Android phone PWA integration (in-scope)
- Deliver Android phone access through the shared browser/PWA experience and Add to Home Screen / Install icon; do not build a native APK.
- Verify the common login, role permissions, workflows, persistence, notifications, and update behavior in the Android phone browser.
- Do not introduce an Android-only backend, feature set, or competing data store.
- Native Android/Room work is paused until the three-target CRM is complete and is not part of the current delivery sequence.

### P1 — Domain workflow parity
- Inventory create/edit/import/delete/restore.
- Leads create/edit/assign/reassign/unassign/stage/follow-up/site visit/complete/delete/restore.
- Team accounts, permissions, attendance, presence, and employee activity.
- Broker directory, permissions, import, recycle bin, and restore.
- Notifications, push registration, acknowledgement, escalation, and completion.
- Settings, backup/recovery, versioning, and admin controls.

### P1 — Verification and release readiness
- Automated contract and permission tests for Admin, Manager, and Associate.
- Data parity and conflict tests across clients.
- iPhone Safari/PWA, Android phone browser/PWA, and laptop/desktop functional and responsive tests. Tablet testing is excluded.
- Confirm the intended MASTER commit is deployed before calling any feature live.
- Record PASS / FAIL / NOT TESTED; an untested device is never a pass.

## 4. Delivery sequence

| Order | Deliverable | Exit condition |
|---|---|---|
| 1 | Shared identity contract across the three PWA targets | Same accounts and server-enforced permissions on iPhone PWA, Android phone PWA, and laptop/desktop; existing login/email workflow preserved |
| 2 | Shared data ownership and sync envelope | Each shared domain has a canonical source, stable ID, version, tombstone, idempotency, and retry behavior |
| 3 | Canonical lead storage and workflow cutover | Reconciliation reviewed, migration explicitly approved, API/client parity proven |
| 4 | Property, team, attendance, activity, and broker synchronization | No competing authoritative device stores; changes reconcile safely |
| 5 | Notification and offline workflow parity | Server acknowledgements, push/in-app state, retries, and confirmation verified |
| 6 | Cross-device acceptance suite | Required devices and roles pass core workflow matrix |
| 7 | Micro / mini-micro bug-fix phase | Structural exit conditions met; cosmetic issues then fixed in batches |

## 5. Non-negotiable safeguards

- MASTER is the production source of truth. No new production branch.
- Preserve approved BNR Hero navy-and-gold design, existing login/account workflow, permissions, data, intro media, notification behavior, and email workflow.
- No destructive migration, bulk import, data reset, or live workflow cutover without reconciliation and explicit approval.
- Permanent ₹0 constraint: no paid services, billing, or paid AI credits.
- The MASTER branch is connected to the Render free development-preview service with auto-deploy on commit. Preview deployment may occur automatically after MASTER commits; verify the resulting deployment before calling it live. No production release, live data migration, bulk import, or irreversible cutover without explicit approval.
- A code commit, CI pass, deployment, and device test are separate evidence categories.
- Do not increase the 50/100 baseline for documentation-only work, isolated unit tests, or unverified implementation.

## 6. Immediate next execution target

Continue **P0 shared identity and authoritative data ownership across the three PWA targets**, while keeping canonical lead migration safely gated. The next work must focus on the active web/PWA CRM: verify and complete canonical lead CRUD integration, stable shared IDs, server acknowledgements, retry/idempotency, conflict handling, and parity across iPhone PWA, Android phone PWA, and laptop/desktop. Do not spend time on APK/native Android/Room development until the All-in-One CRM is complete.

**Decision: STRUCTURE FIRST. MICRO / MINI-MICRO FIXES AFTER STRUCTURAL COMPLETION.**
