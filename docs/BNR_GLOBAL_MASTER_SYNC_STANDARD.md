# BNR Global Master Sync & Cross-Device Standard

**Status:** Permanent project standard  
**Applies:** During CRM development, final completion, and all future maintenance  
**Authority:** MASTER branch is the single source of truth

## Non-negotiable rule

Every approved change committed to `master` must be implemented consistently across exactly these three supported targets: (1) iPhone Safari/PWA with an Add to Home Screen icon, (2) Android phone browser/PWA with an Add to Home Screen icon, and (3) laptop/desktop browser. This scope is permanent unless the user explicitly changes it.

The goal is one CRM, one feature set, one permission model, one authoritative data/backend system, and one consistent experience across devices—not separate mobile and desktop products.


## PERMANENT THREE-TARGET SCOPE LOCK — USER APPROVED 2026-12-07

**This section overrides every older device matrix or platform reference below.**

Supported targets are exactly:
1. **iPhone:** Safari-based CRM/PWA, installable through the iPhone Add to Home Screen action and represented by a home-screen icon.
2. **Android phone:** browser-based CRM/PWA, installable through the Android browser Add to Home Screen / Install action and represented by a home-screen icon. This means the web/PWA experience, not a native Android application.
3. **Laptop/Desktop:** full browser-based CRM experience with desktop workflows.

**Permanently out of current scope:** iPad/tablets and tablet-specific layouts, development, acceptance testing, and support. Do not spend CRM completion time on tablet optimization or testing.

**Native Android work is paused until the All-in-One CRM is complete:** no APK creation, signing, packaging, distribution, native Android app development, Android Studio work, Gradle feature work, Kotlin app work, Room database development/migrations, or native-app CI work. Existing native Android source, commits, workflows, and data are preserved; do not delete or damage them. Do not continue the paused native-app pipeline or count native-only features as completion of the three-target CRM. Android phone functionality must be delivered through the shared browser/PWA experience.

All new CRM implementation, bug fixes, responsive work, and final acceptance must target only the three supported targets above. Preserve one backend, one login/permission model, one shared data model, and equivalent business workflows across those three targets. Test each target explicitly; deployment alone is not device acceptance.

This lock does not authorize deleting existing code or data, changing authentication, replacing the current PWA, altering the approved design, or changing the ₹0 budget. Any future change to this platform scope requires the user's explicit instruction.

## Required implementation standards

1. **Single source of truth:** MASTER is authoritative. Do not create divergent device-specific feature versions or silently maintain separate implementations.
2. **Feature parity:** Every role-authorized CRM capability available on one supported device must be available and functional on the others, unless a documented platform limitation makes an equivalent interaction necessary.
3. **Responsive presentation:** Layout, navigation, cards, tables, dialogs, forms, controls, and typography must adapt to the viewport and input method without hiding functionality or causing clipping, overlap, inaccessible controls, or unintended page scrolling.
4. **Consistent business logic:** Validation, workflows, calculations, permissions, notifications, and state transitions must behave consistently across devices.
5. **Shared backend and data:** Devices must use the same authoritative backend and data model. Changes made on one device must become visible on other devices through the supported synchronization model.
6. **PWA/cache/version handling:** Where applicable, releases must handle service-worker caches and client version updates safely. Stale clients must not silently overwrite newer data; offline changes must reconcile according to an explicit, safe sync strategy.
7. **Backward compatibility and migrations:** Backend/API/schema changes must consider supported older clients, safe migrations, and rollback. Do not ship a change that strands a supported device or corrupts existing records.
8. **Preservation:** Existing approved BNR Hero navy-and-gold design, authentication, roles, permissions, data, media/intro experience, email workflows, and working functionality must be preserved unless a change is explicitly requested and approved.
9. **Cost constraint:** Keep the project within the established ₹0/permanent-free constraint. Do not introduce paid services, billing, or paid AI usage without a separate explicit approval.
10. **MASTER-only discipline:** Implement approved production changes on MASTER. Do not introduce another active production branch or alter unrelated modules as part of a narrow change.

## Mandatory release and verification gate

A change is not considered globally complete merely because it works on the developer's device or because deployment succeeded.

For every change, record:

- The MASTER commit and the deployed release/version.
- The affected modules, roles, APIs, data structures, and client assets.
- The device/browser/viewport combinations tested, including iPhone Safari/PWA, Android phone browser/PWA, and laptop/desktop coverage. Tablet coverage is excluded.
- Functional checks for the changed workflow, including role/permission behavior and data persistence/synchronization where relevant.
- Responsive checks for dialogs, forms, navigation, scrolling, orientation, and touch/mouse/keyboard interaction where relevant.
- Regression checks for unaffected critical workflows and existing data.
- Any unsupported device/browser, blocked test, or known limitation.

Use a status of **PASS**, **FAIL**, or **NOT TESTED** for each relevant check. Never report NOT TESTED as PASS. If a supported device fails, keep the change open, fix it, or explicitly document the blocker; do not declare global completion.

## Deployment and update consistency

- A MASTER commit is not proof that all devices have received the update.
- Confirm the production deployment is live and tied to the intended MASTER commit.
- Confirm clients can obtain the current version through the normal update/refresh flow.
- Verify that the same feature and data behavior is available across supported devices after update.
- Communicate any required user refresh/relogin and any temporary compatibility window.
- Do not claim immediate cross-device visibility where the underlying sync or offline model does not provide it.

## Permanent acceptance principle

**One MASTER. One CRM. One consistent feature set. Every one of the three supported targets. Every approved update. Always.**

This standard survives CRM completion and applies to every future feature, bug fix, security patch, UI change, backend change, dependency update, and maintenance release.

## Locked all-in-one acceptance rules (explicit and permanent)

These rules are mandatory from the first development change through final completion and every later maintenance release. CRM completion does not expire, weaken, or supersede them.

1. **One login system:** The same employee account must authenticate on every supported device. Identity, account status, password lifecycle, and session validation must be governed by the common authoritative authentication system. A separate device-only/demo login must never silently replace the employee's real account.
2. **One central database:** Leads, inventory/properties, employees, attendance, brokers, notifications, and all other shared business records must use one common authoritative data/backend source. Local device storage may be a cache or protected offline queue, never a competing source of truth.
3. **Live cross-device synchronization:** A committed change on one device must propagate to the other supported devices according to the documented sync contract. Sync must handle retries, acknowledgements, ordering, conflicts, deletions/tombstones, and idempotency so that records are not lost or duplicated.
4. **Identical role permissions:** Admin, Manager, and Associate permissions must be enforced by the authoritative server and behave identically on every client. The server must derive role and access from the authenticated account/session; clients must not be trusted to grant themselves permissions. Manager scope and team boundaries must be preserved.
5. **Safe offline operation:** When connectivity is lost, supported offline work must be stored durably in a local pending queue with stable operation IDs and clear pending/synced/failed status. On reconnection, operations must retry safely and reconcile with the server. No silent loss, duplicate creation, or false success is acceptable. If a workflow cannot safely operate offline, the UI must clearly say so rather than pretending it was saved.
6. **No device-specific surprises:** Login loops, unexpected logout, blank screens, popup/dialog misplacement, clipped or overflowing layouts, unusable controls, stale service-worker caches, and broken update/refresh flows are release-blocking defects on supported devices. Responsive behavior must be verified at real device/browser viewports, including orientation and touch/keyboard use where relevant.
7. **Preserve existing BNR assets and business state:** Preserve the approved BNR Hero navy-and-gold design, existing employee accounts and roles, the 104-property baseline and all subsequent valid inventory, existing business data, email and temporary-password workflow, intro animation/media, notification workflows, and all other approved working features. No reset, reseed, destructive migration, replacement of identity/data stores, or removal of an existing workflow without an explicit approved migration and backup/rollback plan.
8. **Permanent ₹0 infrastructure:** Do not add paid hosting, databases, APIs, email, monitoring, AI credits, or other billable dependencies. No billing activation or paid-tier upgrade without separate explicit approval. If a free-tier limit blocks safe operation, stop and report the limit; do not silently incur charges or sacrifice data integrity.
9. **Completion does not waive the rules:** These requirements remain locked after the CRM is declared complete and apply to every future feature, bug fix, security patch, UI change, backend/API/schema change, dependency update, deployment, and maintenance task.

### Required evidence before calling the CRM all-in-one complete

- Demonstrate the same real employee account logging in and out on each supported device/browser class.
- Demonstrate cross-device reads and writes for each shared data domain, including leads, inventory, employees, attendance, brokers, and notifications.
- Verify Admin, Manager, and Associate positive and negative permission cases on each relevant client; include manager team-scope checks.
- Exercise offline queueing, app/browser restart while offline, reconnect/retry, duplicate retry, conflict handling, and server acknowledgement.
- Verify login/session expiry and recovery, email temporary-password flow, service-worker update/cache refresh, and no login redirect loops.
- Test responsive dialogs/popups, navigation, forms, scrolling, and screen layouts on iPhone Safari, Android, tablet, and laptop/desktop.
- Record evidence against the exact MASTER commit and deployed version. Mark every device/workflow **PASS**, **FAIL**, or **NOT TESTED**. All required checks must PASS before global completion; NOT TESTED is never a pass.
- Confirm the existing accounts, inventory baseline, and business data remain intact after migration and deployment.

**Locked acceptance statement:** One employee login. One authoritative database. Live safe synchronization. Identical server-enforced permissions. Reliable offline queueing. No device-specific release blockers. Preserve all existing BNR assets and data. ₹0 infrastructure. These rules remain mandatory forever, including after CRM completion.

## Locked testing-data declaration and communication rule

1. **Current dataset is test data:** All data currently present in the BNR CRM—including every user/account, employee, lead, property/inventory record, attendance entry, broker record, notification, and other stored record—is testing/demo data. There are no real users or real business records in the current CRM dataset, as explicitly confirmed by the user.
2. **Treat current records accordingly:** During current development, debugging, verification, and test workflows, treat the existing CRM users and records as test data. Do not repeatedly raise hypothetical concerns that these current records are real or production customer data.
3. **No unnecessary warnings:** Do not add repetitive or irrelevant cautions about exposing real customer/user data when discussing or testing the current dataset. Keep explanations focused on the actual technical issue and the requested task.
4. **Scope of this declaration:** This rule describes the current CRM dataset only. If the user later introduces real business/user data or explicitly changes this declaration, follow that updated direction. Do not assume that test data status removes the need to preserve the existing test dataset or to follow the user's ₹0, MASTER-only, and no-unapproved-live-release requirements.
5. **Preserve the test environment:** Do not wipe, reset, reseed, or replace current test users or records unless the user explicitly requests and approves that action.

**Locked communication principle:** The current BNR CRM dataset is testing data, not real user/business data. Stop presenting hypothetical real-data concerns as if they apply to these current records.

## Permanent rule-change governance

All project-wide rules, standards, constraints, and approved decisions that the user establishes for BNR CRM must be recorded in the MASTER documentation—not left only in chat history, informal notes, or an unmerged working copy.

- Record each newly approved permanent rule in the appropriate MASTER document, or create a clearly named document when the rule belongs to a distinct subject.
- Keep the wording faithful to the user's approved intent. Do not silently weaken, reinterpret, or remove an existing rule.
- Include scope, effective status, acceptance criteria, preservation constraints, and any verification evidence where applicable.
- Link new rule documents from the relevant MASTER index/README so they can be found and treated as authoritative.
- Commit approved rule changes to MASTER with a clear commit message and preserve Git history.
- If a new decision conflicts with an existing locked rule, identify the conflict and obtain explicit user direction before changing or superseding the old rule.
- Distinguish **approved/locked**, **proposed/pending approval**, and **superseded** rules. A discussion or suggestion alone does not silently become an approved requirement.
- Apply every active approved MASTER rule to future implementation, testing, deployment, and maintenance, including after CRM completion.
- Documentation records the requirement; implementation and technical enforcement must still be verified separately. Never claim a rule is technically enforced merely because it is documented.

**Rule-governance principle:** Every approved permanent BNR rule must have one discoverable, version-controlled source of truth on MASTER, with its history preserved.


## Locked MASTER-to-LIVE release sequence (approved permanent rule)

**Status:** Approved and permanently locked by the user  
**Applies:** Every feature, bug fix, UI change, backend change, security patch, and maintenance update

1. **Develop and verify before release:** Complete the requested change and run its relevant regression tests and device/workflow checks before treating it as release-ready. Do not put unfinished or unverified work into the live CRM.
2. **MASTER is the permanent source of truth:** Once the change has passed its required checks and is approved for release, commit the verified change to the `master` branch. No alternate branch may become a competing permanent source of truth.
3. **Release the exact verified MASTER version:** Deploy only the approved MASTER commit. Record the commit SHA and deployed version, then verify the live service and the affected workflows against that exact version.
4. **Live must remain working:** The live CRM must always stay on the last known-good, approved release. Never replace a working live release with a partial, failing, or unverified update.
5. **No automatic release from every commit:** A commit to MASTER does not by itself authorize deployment. Every live release requires the user's explicit approval.
6. **Failed release means stop and recover:** If post-deployment checks fail, stop further rollout and restore the last known-good release where technically possible. Investigate and fix the issue; do not leave a known-broken version as the accepted live baseline.
7. **Preserve existing CRM state:** No release may reset, reseed, overwrite, or discard existing accounts, permissions, inventory, leads, attendance, or other stored data. Any required migration must have a documented backup, compatibility, and rollback plan and explicit approval.
8. **Report evidence honestly:** For each release, report separately: code commit, tests and device checks performed, deployment status, live verification result, and any checks marked FAIL or NOT TESTED. A successful commit or CI run alone is not proof that the live CRM is working.

**Locked release sequence:** Implement → Test → Verify → User approval → Commit verified version to MASTER → User approval for live release → Deploy exact MASTER commit → Verify live → Keep that verified release as the working live baseline.

**Permanent acceptance principle:** MASTER holds the approved, verified permanent code. LIVE runs only an explicitly approved, verified release of MASTER. Stability of the live CRM takes priority over releasing unfinished changes.


## Permanent all-in-one CRM completion percentage and continuity ledger

**Status:** Approved and permanently locked by the user  
**Applies:** Every meaningful CRM change, progress update, new chat continuation, and final completion assessment

1. **Mandatory progress report:** With every meaningful change/update, report the overall All-in-One CRM completion as **X/100%**. Include the percentage in the same update as the commit/test/deployment status.
2. **One shared reference:** Treat the latest explicitly recorded percentage and its accompanying progress snapshot as the shared continuity checkpoint. When work resumes in a new chat, retrieve this rule/ledger and continue from the recorded pending work; do not restart the assessment or invent a new baseline.
3. **Initial reference checkpoint:** The user identified the previous overall progress reference as **75/100%**. Record 75% as the user-provided historical reference point, not as a newly independently audited score. Re-audit the actual project state before changing that baseline or claiming a more precise current score.
4. **Evidence-based scoring:** Score actual end-to-end working capability against the locked All-in-One acceptance requirements in this document. A feature discussed, designed, partially coded, committed, or passing an isolated unit test is not automatically complete. Consider implementation, backend integration, persistence, permissions, regression coverage, supported-device behavior, and verification evidence as applicable.
5. **No percentage inflation:** Do not increase the score for documentation-only work, cosmetic progress, repeated commits, or a test that does not establish working user capability. A fix may increase the score only when it closes a measurable requirement or removes a verified blocker. If a regression reduces capability, reduce the score and explain why.
6. **Stable scoring model:** Assess completion across these capability areas: authentication and account lifecycle; roles and server-enforced permissions; leads and complete lead workflows; inventory/property management; employees/team/attendance/broker management; notifications and follow-up automation; authoritative backend/data persistence; cross-device synchronization and offline recovery; responsive UI/PWA reliability; security, backup/restore, release/update safety; and end-to-end regression/device verification. Evaluate the required evidence and user impact, not merely the count of modules.
7. **Every update must show:** (a) overall completion X/100%; (b) previous checkpoint and percentage change; (c) what was completed and verified in this update; (d) what remains pending or blocked; (e) relevant MASTER commit and CI/test evidence; (f) device/live deployment status separately, including NOT TESTED where applicable; and (g) the next concrete task to resume.
8. **Keep a dated history:** Append a concise dated checkpoint whenever the percentage is reassessed. Preserve prior checkpoints rather than silently replacing them. Each checkpoint must identify whether the score is user-provided, estimated, or evidence-audited, and cite the relevant commit/test evidence when available.
9. **Honest uncertainty:** If the available evidence is insufficient to calculate a reliable change, retain the last defensible score and label the new work as pending assessment. Never fabricate precision. A 100/100% score is allowed only after all mandatory All-in-One acceptance checks above have passed; NOT TESTED is not complete.
10. **Continuity instruction:** If the user reminds the assistant of a previously stated percentage, reconcile it with the latest saved checkpoint and project evidence. Use the latest valid checkpoint as the resume point and continue from its pending-work list. Do not make the user repeat the full project history.

### Progress checkpoint history

| Checkpoint | Overall completion | Basis | Notes |
|---|---:|---|---|
| Historical reference supplied by user | 75/100% | User-provided, not independently re-audited in this entry | Starting reference for the permanent progress ledger. Reassess against current MASTER code, tests, and outstanding All-in-One requirements before claiming a fresh audited score. |
| 2026-12-07 source-and-CI audit | 50/100% | Evidence-based source audit with latest code CI; runtime/device/live checks not performed | Replaces 75% as the current checkpoint. 75% remains preserved as the user's earlier historical estimate. See audit breakdown in the 2026-12-07 progress checkpoint note below. |

**Locked progress-report format:**  
**Overall All-in-One CRM: X/100%** · Previous checkpoint: Y/100% · Change: +/−Z% · Verified in this update: … · Pending: … · Evidence: … · Next task: …

**Permanent principle:** One shared, evidence-based percentage. Every meaningful update records progress and pending work. Every new chat resumes from the latest saved checkpoint—not from guesswork.


### 2026-12-07 progress checkpoint — current audited estimate

**LOCKED CURRENT BASELINE — Overall All-in-One CRM completion: 50/100%.** This is the current source-and-CI evidence-based engineering estimate and the official progress reference until a later evidence-backed reassessment. It is not a live runtime/device certification. It supersedes the 75% user-provided historical reference for current progress reporting; the historical 75% remains preserved above. Every meaningful future CRM update must state the current overall percentage out of 100, the change from this/latest checkpoint, and the evidence for any score movement.

| Capability area | Audit score | Source-based reason |
|---|---:|---|
| Authentication and account lifecycle | 65% | Web auth has Supabase-backed employee/session adapters and tests, with local fallback paths; Android still has a separate local identity path. |
| Server-enforced roles and permissions | 60% | Web server has authenticated route and role/permission checks; cross-client permission parity and full team-scope verification are not demonstrated. |
| Leads and end-to-end lead workflows | 45% | Stage actions and assignment history are central, but full lead records and current stage projection still use browser localStorage; site-visit retry recovery remains open. |
| Inventory/property management | 60% | Web server-side inventory JSON store supports CRUD and validated 104-property baseline; not yet one shared database across clients. |
| Team, attendance, and broker management | 50% | Broker Connect has a Supabase adapter and employee records have a durable adapter; attendance/team state still includes server-local JSON paths and device parity is unverified. |
| Notifications and follow-up automation | 65% | Central Supabase notification engine, push subscriptions, scheduled notification lifecycle, and recent site-visit retry idempotency exist; end-to-end device delivery and recovery still need runtime proof. |
| One authoritative backend/data model | 35% | Several domains use Supabase, but leads use localStorage, inventory/attendance use server-side JSON, and Android has Room/local seeded data. |
| Cross-device synchronization and offline recovery | 15% | The cross-device audit explicitly records separate web/Android persistence and an incomplete, disconnected Android Firestore sync path; no complete durable offline queue is verified. |
| Responsive UI/PWA reliability | 60% | Extensive responsive web UI exists and recent popup/login work is recorded, but the mandatory real-device matrix is NOT TESTED in this audit. |
| Security, backup/restore, and release/update safety | 55% | Server-side session/authorization controls and release governance exist; a full current security, backup-restore, service-worker and live rollback drill is not evidenced here. |
| End-to-end regression and device verification | 40% | Latest persistence CI passed 24/24 tests for code commit 2fa2dfb; tests are largely Node/source/adapter contracts, not full browser/device acceptance. No live deployment was performed. |

**Scoring method:** Equal-weight average of the 11 capability-area scores above = 50/100. Scores reflect demonstrated implementation maturity, not feature count or documentation volume. Any NOT TESTED item remains incomplete for global acceptance. This is a calibrated engineering estimate and must be revised when new implementation or runtime evidence changes a capability score.

**Evidence reviewed:** MASTER head at the time of audit was documentation-only commit 86bf6b7; latest application-code/test commit was 2fa2dfb. GitHub Actions run 47696742940 completed successfully for 2fa2dfb, with the isolated persistence test job passing 24 tests. The repository's cross-device architecture audit records separate web and Android persistence paths and incomplete Android Firestore integration. The lead workflow trace records that full lead records remain in browser localStorage while assignments and lead actions are central. No live deployment or physical-device test was performed during this audit.

**Next task to resume:** Implement site-visit scheduling recovery so a failed reminder scheduling attempt can be retried safely without duplicate local activities; then continue canonical lead CRUD and cross-device sync discovery.
### 2026-12-07 progress update — site-visit reminder recovery implemented

**Overall All-in-One CRM: 50/100%** · Previous checkpoint: 50/100% · Change: **0 percentage points**. The implementation and contract tests are now committed and CI-verified, but the recovery UI has not yet been exercised in a real browser/device session. Under the locked evidence-based scoring rule, this code/CI result alone does not justify increasing the overall completion score.

**Implemented on MASTER:**
- Site-visit activities now retain the exact scheduling payload while reminder delivery is pending.
- A **Retry Reminders** action appears on a site-visit activity only when reminder scheduling is pending.
- Retry uses the same lead/associate/visit timestamp tuple, reusing the server's deterministic lifecycle/event keys.
- Successful scheduling marks the activity scheduled, stores the central action reference and delivery count, and clears the retry payload.
- Failed scheduling preserves the payload, pending state, and a bounded error message so the user can retry later.
- A duplicate submit for the same lead, associate, and visit timestamp reuses the existing local activity rather than appending another activity. Legacy activities without visitAt can be matched by their existing displayed time.
- A submit-in-flight guard and retry-in-flight guard prevent repeated taps from starting concurrent client requests.

**Commits:**
- 7603688accaeb9e41c5f15e4fd2ac38dea277630 — recovery handler and retry UI
- 7d471e7748980f71a20c2df1fdddb998f4fcfd5b — legacy activity reuse
- f8479d5d41e0024f6300be8943cee8ed11d94f2c — recovery contract tests
- d8a085d2b66539637411428fc81e15298d539aee — corrected test patterns
- b95f57a6ea31d4eb6b2bc0dc3da63e2046b8977e — inline script syntax test
- e6f402902acdcbd9f6c1e92dea7901194ca287ac — corrected script extraction test

**Verification:** GitHub Actions run 47698460887 completed successfully on exact MASTER commit e6f402902acdcbd9f6c1e92dea7901194ca287ac; persistence suite **28/28 passed**, including site-visit retry, duplicate prevention, visible pending recovery, and inline browser-script syntax parsing. An earlier intermediate CI attempt failed due to test-regex syntax; that was corrected, and the later exact-commit run passed.

**Not verified:** Real browser behavior, persistence across an actual browser restart, iPhone Safari/Android/tablet/laptop rendering, live reminder delivery, and live deployment. No deployment was performed.

**Next task to resume:** Verify the retry action and saved payload behavior in a real browser/device test session; then continue tracing and implementing canonical lead CRUD and cross-device synchronization.
### 2026-12-07 progress update — canonical lead record foundation staged

**Overall All-in-One CRM: 50/100%** · Previous checkpoint: 50/100% · Change: **0 percentage points**. This update establishes the schema/data contract and static regression coverage; it does not yet provide a live canonical lead API or user-visible end-to-end capability, so the score remains unchanged under the locked evidence rules.

**Completed on MASTER:**
- Audited the actual Add Lead form and current lead object fields, including an important gap: the form reads email and source but current `submitNewLead()` does not persist those values into the lead object.
- Confirmed live Supabase has no canonical full lead table. Existing `lead_assignments`, `lead_assignment_history`, `bnr_lead_actions`, and deletion tombstones remain supporting workflow data, not lead records.
- Defined `public.bnr_leads` as an empty canonical record store with original text IDs, searchable core fields, legacy owner snapshot, complete JSONB payload for unknown/custom fields, actor/timestamp metadata and optimistic version field.
- Staged additive DDL with RLS and service-role-only table access. No foreign keys or unique phone constraint were added, avoiding accidental rejection of historical employee references or legitimate repeat inquiries.
- Documented assignment precedence, current role visibility (Admin/Manager full directory; Associate sees assigned leads), API contract, reconciliation precedence, tombstone protection, duplicate handling, dry-run gates and rollback plan.
- Added 8 canonical schema/preservation contract tests to the persistence test suite.

**Key commits:**
- `f6bd95cf42a3b6e0bf49275b2d77b001e97eea5c` — staged canonical lead DDL (empty table definition only)
- `7aa9c103916936369c95f7d9b5436144fdfc625e` — canonical lead data contract and migration plan
- `cca58dc6148e1945d192dd0bfe821059ef208a8a` — initial contract tests
- `9791bed1d03099decf6b5aa75aebf3cd1fba4fe6` — test corrections after first CI failure
- `6bcb9c25689d049a54f510af36317d036cc03664` — final passing test correction
- `31850b134c93c1cfda6214a9c428afde5dc69fc0` — recorded final evidence

**Verification:** GitHub Actions run [47699381879](https://github.com/anilrealities-bit/testing-crm/actions/runs/47699381879) passed on exact MASTER commit `6bcb9c25689d049a54f510af36317d036cc03664`; persistence suite **36/36 passed** (8 new canonical schema contract tests). Two earlier intermediate runs failed because test assertions did not match the exact wording in the design document; assertions were corrected and the final exact-commit run passed.

**Not done / not verified:**
- The DDL migration is staged in GitHub only; it has **NOT** been applied to live Supabase.
- No existing lead data has been copied or changed.
- Canonical lead API is **NOT IMPLEMENTED**; the CRM still uses localStorage as its active lead source.
- No live SQL execution, data migration, shadow read, browser test, device test or live deployment was performed.

**Next task to resume:** Implement authenticated canonical lead API routes using synthetic test records only (list/detail/create/update with version conflict handling and server-enforced visibility); then implement a read-only reconciliation preview for baseline/local/custom IDs, assignment precedence and tombstones. Keep the staged migration unapplied and the current localStorage source active until API and reconciliation parity tests pass.


## 2026-12-07 — Canonical Lead API foundation checkpoint

**Overall All-in-One CRM completion: 50/100%. Previous checkpoint: 50%; change: 0 percentage points.** The API foundation is not a staff-facing integrated capability yet, so the locked overall score does not increase.

**Implemented on MASTER**
- Added `web/canonical_lead_api.js` with authenticated server-side list/detail/create/update handlers.
- Wired isolated `/api/leads` routes in `web/server.js`; explicitly excluded the existing `/api/leads/assignments` route so the legacy assignment workflow is not intercepted.
- Uses server-side `SUPABASE_SERVICE_ROLE_KEY`; client-supplied role/actor identity is not used for authorization.
- Admin/Manager list visibility remains full-directory; Associates see only their assigned leads. Explicit assignment rows override legacy owner fields, including explicit unassignment.
- Tombstones are excluded from reads and block recreation of deleted IDs.
- Create requires a stable ID or idempotency key, preserves unknown JSONB fields, and forces Associate-created ownership to the authenticated Associate rather than accepting spoofed owner fields.
- Update uses optimistic version matching and allowlisted non-stage fields. Stage/status updates remain blocked until they can be coordinated with the central lead-action lifecycle.
- The legacy CRM UI still uses localStorage; no client cutover or dual-write was enabled.

**Verification**
- GitHub Actions [47700435641](https://github.com/anilrealities-bit/testing-crm/actions/runs/47700435641) passed on exact MASTER commit `a26e65598eef1d5e87b8d3965ab04ca58ac3b52f`: persistence suite **45/45 passed**.
- Synthetic tests only. No live Supabase migration, live API call, browser/device test, shadow read or deployment was performed.
- Canonical table `public.bnr_leads` remains absent from live Supabase; routes fail closed with HTTP 503 until the separately staged migration is explicitly approved and applied.
- Existing lead data and localStorage source remain untouched.

**Pending**
1. Add read-only reconciliation preview for source IDs, custom fields, assignments, stages/actions and tombstones using synthetic fixtures.
2. Add stronger API integration tests for full detail and request routing.
3. After explicit approval only: backup, apply the empty-table migration, then run synthetic/live-safe verification before any data import.
4. Shadow-read and parity checks; only later consider dual-write and UI cutover.

**Next task:** Build the read-only reconciliation preview. Do not apply the Supabase migration, import data, change the UI source of truth, or deploy without explicit approval.

## 2026-12-07 — Read-only reconciliation preview checkpoint

**Overall All-in-One CRM completion: 50/100%. Previous checkpoint: 50%; change: 0 percentage points.** This remains an engineering foundation; it is not yet connected to the live CRM screens or live canonical data.

**Additional implementation on MASTER**
- Added `web/lead_reconciliation_preview.js`, a pure read-only reconciliation engine.
- Added Admin-only `POST /api/leads/reconciliation-preview`. It requires the existing Root Admin/Admin session, requires baseline and local snapshot arrays, caps request size at 1 MB, and only analyzes the supplied payload in memory. It makes no database calls and performs no writes.
- Preview joins by exact ID, preserves unknown/custom fields, reproduces the current baseline/local overlay and the existing Priya/Sunil baseline-owner fallback rule, then applies central assignment precedence (including explicit unassignment).
- Tombstoned leads are suppressed. Latest stage actions are compared with canonical updated timestamps; newer resets resolve to NEW. Duplicate IDs, missing names, unknown stages, orphan references, and canonical divergence are surfaced as blocking conflicts.
- The preview endpoint is excluded from the generic `/api/leads/:id` matcher. Existing `/api/leads/assignments` remains excluded too.

**Verification**
- GitHub Actions [47700856615](https://github.com/anilrealities-bit/testing-crm/actions/runs/47700856615) passed on exact MASTER code/test commit `a459e48b1018bde86d3831d539b99f6e916381b6`: persistence suite **56/56 passed**.
- Synthetic fixtures only. No current user/staff lead snapshots were submitted to the endpoint; no live Supabase data was read or changed.
- Live `public.bnr_leads` table remains absent; staged migration remains unapplied. Canonical routes return 503 until the table exists.
- No client UI integration, shadow read, dual-write, data import, browser/device verification or deployment occurred.

**Next task:** Add deeper route-level tests for the Admin-only preview endpoint and build a safe snapshot export/preview workflow that can compare real source snapshots only after a separately approved, read-only collection step. Keep localStorage as the active CRM source. Do not apply migration, import data or deploy without explicit approval.

## 2026-12-07 — Admin local reconciliation preview workflow checkpoint

**Overall All-in-One CRM completion: 50/100%. Previous checkpoint: 50%; change: 0 percentage points.** This remains a controlled admin diagnostic, not a canonical data cutover or a staff-facing CRM completion milestone.

**Implemented on MASTER**
- Extracted the reconciliation request handler into `web/lead_reconciliation_route.js` with injected auth/preview dependencies.
- Wired `POST /api/leads/reconciliation-preview` through the extracted handler.
- Request processing now verifies the Admin session before attaching body handlers, validates JSON and required arrays, enforces the 1 MiB limit without forcibly destroying the request socket, and returns no-store JSON responses.
- Added route-level synthetic tests for successful preview, unauthenticated 401, malformed JSON, missing arrays, oversized payload, and auth dependency failure.
- Added an explicit control in Admin → Backup & Recovery: **PREVIEW LOCAL LEAD SNAPSHOT**.
- The control submits only the current browser's baseline lead set, saved lead set and locally stored lead tombstones to the same-origin endpoint. It reports summary/conflict counts and makes no local or server-side data writes.
- The panel explicitly warns that central assignment rows, central stage/action records and canonical database rows are not included in this local-only preview. It does not claim a complete reconciliation of all data sources.
- Server-side Admin session enforcement remains authoritative; client role check is only a UI guard.

**Verification**
- GitHub Actions [47701859659](https://github.com/anilrealities-bit/testing-crm/actions/runs/47701859659) passed on exact MASTER code/test commit `0832b68fc9847d6852d858e718ca724dd9c723f8`: persistence suite **63/63 passed**.
- No real staff/customer snapshot was submitted. No live Supabase table was read or changed.
- No live browser or physical-device verification; the new Backup & Recovery control is code/CI verified only.
- No migration, import, dual-write, canonical UI cutover or deployment was performed.

**Next task:** Add a controlled read-only server snapshot of central lead support records (assignments, stage actions and deletion tombstones) and combine it with the explicit local browser snapshot. Keep the canonical table optional/absent-safe. Before any real snapshot is submitted, clearly show the exact data categories being sent and require an Admin click. Do not apply migration, import data or deploy without explicit approval.

## 2026-12-07 — Central support snapshot integration checkpoint

**Overall All-in-One CRM completion: 50/100%. Previous checkpoint: 50%; change: 0 percentage points.** The preview is a diagnostic workflow only. It does not create the canonical lead store or switch the CRM screens to it.

**Implemented on MASTER**
- Added `web/central_lead_snapshot.js`, a server-only read-only loader for:
  - `public.lead_assignments` — current assignment/explicit-unassignment rows.
  - `public.bnr_lead_actions` — stage lifecycle records (the preview filters `STAGE_UPDATE` and `STAGE_RESET`).
  - `public.bnr_deleted_record_tombstones` — lead deletion tombstones.
- The loader uses only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the server. It issues GET requests with explicit column allowlists, stable ordering and bounded pagination; no browser credential or service key is exposed.
- The endpoint replaces browser-supplied assignment/action data with server-authoritative rows and unions local tombstones with central tombstones. If any central table cannot be read, it returns a safe 503 and does not produce a partial preview.
- The UI now reports central source counts alongside local/canonical preview counts. It clearly states that canonical lead rows are excluded because `public.bnr_leads` is still absent.
- Live schema was inspected read-only: `lead_assignments` 11 rows, `bnr_lead_actions` 40 rows, `bnr_deleted_record_tombstones` 3 rows. No data was changed.
- Supabase table inspection confirmed the actual column names used by the loader. The live canonical `bnr_leads` table remains absent; its staged migration remains unapplied.

**Verification**
- GitHub Actions [47702210998](https://github.com/anilrealities-bit/testing-crm/actions/runs/47702210998) passed on exact MASTER code/test commit `cc44ad6b12acad6c5e5dfe1a73221b78a6ce01ce`: persistence suite **69/69 passed**.
- Synthetic tests validate service-role headers, GET-only access, explicit selected columns, central assignment/tombstone precedence, failure closed, and no writes.
- Live schema metadata and row counts were inspected read-only; the new server loader itself was not executed against live Supabase, and no real lead snapshot was submitted.
- No browser/device verification or deployment was performed.

**Next task:** Add a server-side dry-run reconciliation report export that includes only IDs, counts, conflict codes and source timestamps by default (no client names, phone numbers or emails), then test the export and its download flow. Keep full raw records out of logs and default reports. Do not apply the migration, import data, cut over the CRM UI or deploy without explicit approval.

## 2026-12-07 — LOCKED: Admin metadata-only lead reconciliation report

**Overall All-in-One CRM: 50/100%** · Previous checkpoint: 50/100% · Change: 0 percentage points. This is a safe diagnostic/export capability, not a canonical lead cutover milestone.

**Locked implementation on MASTER**
- Admin → Backup & Recovery now offers **PREVIEW LOCAL LEAD SNAPSHOT** and **DOWNLOAD SAFE DRY-RUN REPORT** as separate explicit actions.
- Both actions submit the current browser baseline lead objects, saved lead objects and local lead tombstones to the CRM server for in-memory reconciliation only. The UI discloses that the submitted lead objects may contain client names and contact details. Central assignments, stage actions and lead tombstones are read server-side; service credentials never reach the browser.
- The report download is JSON metadata only: lead IDs, source/summary counts, record decision/readiness/source/version/conflict codes, and source timestamp ranges. It must never contain client names, phone numbers, email addresses, notes, raw proposed lead objects or raw conflict messages.
- Server response is a no-store attachment. No server-side report file, DB row, localStorage entry or import is created. No CRM record is changed. A central-source read failure blocks the report; partial reports are not allowed.
- The endpoint is Admin-session protected before request-body processing, has a 1 MiB request cap, and remains excluded from the generic canonical lead route matcher. Client-side role checks are not treated as authorization.
- Browser download uses a temporary object URL and revokes it after download initiation. The export is a diagnostic artifact only.

**Verification**
- GitHub Actions [47702644003](https://github.com/anilrealities-bit/testing-crm/actions/runs/47702644003) passed on exact MASTER code/test commit `e82835fc1dcc4ce63b300d45fb0228ddf8d99694`: **72/72 persistence tests passed**.
- Synthetic PII canaries confirm the report excludes names, phone numbers, email addresses and raw lead payloads. Tests also cover source timestamp ranges, attachment/no-store headers, Admin-only access, fail-closed central reads, route isolation and browser action syntax.
- No real staff/customer snapshot was submitted; no lead rows were modified; no migration, import, dual-write, UI source cutover or deployment was performed.
- Browser/device download behavior remains **NOT TESTED**. Do not describe this as live-verified.

**Hard lock — no implied permissions**
- This report does not authorize applying `public.bnr_leads`, importing any real lead data, enabling shadow-read/dual-write, changing the active localStorage source, or deploying to LIVE.
- Preserve all existing CRM screens, BNR Hero theme, accounts, permissions, intro media, email flow and data. All further changes remain MASTER-only and must pass regression CI.
- Any future report-field expansion must be reviewed against the metadata-only privacy contract and add explicit redaction tests before merge.