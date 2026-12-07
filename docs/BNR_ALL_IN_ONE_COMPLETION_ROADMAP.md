# BNR All-in-One CRM — Structural Completion Roadmap

**Branch:** MASTER  
**Reviewed:** 2026-12-07 (Android auth, CI, and Render preview deployment checkpoint)  
**Priority:** Complete the All-in-One CRM structure before micro and mini-micro bug fixing.  
**Overall completion:** 50/100 (last verified structural baseline; not a ceiling. Re-score after each material implementation milestone using the evidence ledger below).  
**Change scope:** Roadmap documentation only. No application code, database schema, or live records changed in this update.

## 1. Locked execution order

1. Complete core CRM structure and shared workflows.
2. Complete common identity, permissions, and authoritative data ownership across web and Android.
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
| Device parity | iPhone Safari, Android, tablet, laptop/desktop require the same role-authorized workflows and backend | Not verified |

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

### P1 — Android integration
- Replace local-only login with the common identity contract.
- Use Room as a cache and durable offline queue with non-destructive schema migrations.
- Do not connect the incomplete Firestore listener as a production sync mechanism.
- Await real server acknowledgements before showing a mutation as saved.
- Gate demo seed data safely for production only after migration and regression tests.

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
- iPhone Safari, Android, tablet, and laptop/desktop functional and responsive tests.
- Confirm the intended MASTER commit is deployed before calling any feature live.
- Record PASS / FAIL / NOT TESTED; an untested device is never a pass.

## 4. Delivery sequence

| Order | Deliverable | Exit condition |
|---|---|---|
| 1 | Shared identity contract and Android role mapping | Same accounts and server-enforced permissions; web login/email workflow preserved |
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

Continue **P0 shared identity and cross-device data ownership**, while keeping canonical lead migration safely gated. Android server authentication, role mapping, first-login password setup, and removal of automatic demo seeding have been implemented and CI-verified. The next safe implementation slice is a non-destructive Room migration and stable shared-ID/cache/outbox design. First audit current schema history and existing local rows; do not change the database schema or activate writes until a migration plan is tested. Then implement domain synchronization in dependency order, beginning with leads and inventory.

**Decision: STRUCTURE FIRST. MICRO / MINI-MICRO FIXES AFTER STRUCTURAL COMPLETION.**
