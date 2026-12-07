# Bombay Nest Realities CRM — Permanent Rule Book

**Status:** LOCKED — user-approved 2026-12-07  
**Authority:** MASTER branch, except the separately approved Notifications Central System workstream  
**Purpose:** Binding rules for all work until the All-in-One CRM is complete and for future maintenance unless the user explicitly changes a rule.

## 1. Supported platform scope — permanent lock

Only these three targets are supported and count toward completion:

1. **iPhone:** Safari-based CRM/PWA, available through an iPhone Home Screen icon.
2. **Android phone:** browser-based CRM/PWA, available through an Android Home Screen / Install icon. This is the same web CRM, not a native Android app.
3. **Laptop/Desktop:** browser-based CRM with complete desktop workflows.

**Tablet/iPad is permanently removed from the current scope.** Do not build for tablets, optimize tablet layouts, test tablets, or include tablets in acceptance matrices or completion scoring.

## 2. Native Android / APK pause

Until the three-target All-in-One CRM is complete:

- Do not create, build, sign, package, distribute, or test APKs.
- Do not develop a native Android application.
- Do not perform Android Studio, Kotlin, Gradle feature, Room database, Room schema, or Room migration work.
- Do not continue native Android CI as a CRM deliverable.
- Do not count native Android-only features or tests toward All-in-One CRM completion.

Existing native Android source code, commits, workflows, artifacts, and local data must be preserved. This is a pause, not permission to delete, reset, or damage them. Android phone support must be delivered through the shared browser/PWA.

## 3. MASTER and branch discipline

- MASTER is the sole branch for normal CRM implementation and release work.
- Do not create or use additional production branches.
- Exception: the Notifications Central System was explicitly approved for its own separate branch. Keep that work isolated there unless the user explicitly changes the instruction.
- Do not merge, delete, retarget, or rewrite branches/PRs without explicit authorization and a verified impact review.
- A MASTER commit is not proof of deployment. Verify Render status and exact commit before calling a change live.

## 4. Strict preservation rule

Unless the user explicitly requests a change, preserve the entire existing CRM, including:

- Approved BNR Hero Navy Blue + Luxury Gold design and the approved Light Mode toggle behavior.
- Existing UI, navigation, modules, forms, cards, dialogs, responsive behavior, and working interactions.
- Login, employee accounts, temporary-password email flow, first-login permanent-password change, sessions, roles, and permissions.
- Existing business records, inventory, leads, assignments, activity history, attendance, tombstones, and broker data.
- Intro animation, video, music, logos, and other approved media.
- SMTP/transactional email configuration and verified delivery behavior.
- Notifications, scheduling, acknowledgement, escalation, and recovery workflows.
- Existing backend, APIs, integrations, and working persistence.

Make only the requested change. Do not silently redesign, remove, reseed, reset, replace, or simplify unrelated systems.

## 5. One CRM across the three targets

- One CRM, one authoritative backend/data model, one identity system, one permission model, and consistent business workflows.
- Admin, Manager, and Associate permissions must be enforced server-side.
- iPhone PWA, Android phone PWA, and laptop/desktop must use the same employee accounts and business records.
- Local browser storage is not a competing source of truth. Any offline work must be explicit, durable, safely retryable, and reconciled without silent loss or duplication.
- Do not report a write as saved until the authoritative server has acknowledged it.
- Preserve IDs, custom fields, assignment history, stage/action history, deleted IDs, and tombstones through migrations and synchronization.

## 6. Delivery order

1. Finish the All-in-One CRM structure and core workflows.
2. Complete canonical data ownership, persistence, and shared synchronization.
3. Complete identity, role/permission enforcement, and workflow parity across the three supported targets.
4. Complete notifications, recovery, backup, and safe offline behavior.
5. Complete integration/regression tests and real browser acceptance on iPhone, Android phone, and laptop/desktop.
6. Only after structural completion, batch micro and mini-micro UI fixes, except when a defect blocks a core workflow or creates security/data-loss risk.
7. Conduct final staff-readiness verification before any production release.

## 7. Data safety and release gates

- No destructive migration, bulk import, data reset, canonical source cutover, or irreversible live change without a verified backup/reconciliation plan and explicit user approval.
- Keep staged migrations staged until approved. Do not invent schema snapshots or migration results.
- Treat code commit, unit/contract CI, deployment, browser test, and physical-device test as separate evidence.
- Mark every relevant acceptance item PASS, FAIL, or NOT TESTED. Never present NOT TESTED as PASS.
- Do not claim a feature is live until the exact MASTER commit is confirmed live on the preview.
- Preserve rollback capability and report blockers honestly.

## 8. Permanent ₹0 budget

- Project budget is ₹0. Do not activate billing, paid hosting, paid APIs, paid AI credits, paid email, or paid monitoring.
- If a free-tier limit prevents safe operation, stop and report it. Never silently incur charges or compromise data safety.

## 9. Locked completion score

**Current All-in-One CRM completion: 45/100 (45%)** for the three supported targets.

The score uses the seven weighted categories and evidence notes in `docs/BNR_ALL_IN_ONE_COMPLETION_ROADMAP.md`. This replaces the previous 50/100 broad-scope checkpoint because native Android-only work is now out of scope. The score is a structural completion measure, not a count of commits, hours, screens, or code volume.

- Documentation-only changes do not increase the score.
- Native Android/APK/Room work does not increase the score while paused.
- CI success or deployment alone does not increase the score.
- Increase only after a material in-scope capability is implemented and supported by the required integration and acceptance evidence.
- Re-score transparently after each material milestone; never inflate or guess.

### 9.1 Mandatory live-update completion report — permanent lock

After every CRM repair or update is confirmed **LIVE** on the development preview:

- Report the current **overall All-in-One CRM completion as X/100 (Y%)**.
- Show the previous score, the new score, and the percentage-point change.
- Briefly identify the specific in-scope capability that changed the score and the verification evidence supporting it.
- If the update is only a repair, documentation change, refactor, or deployment and does not materially advance verified completion, retain the existing score and explicitly report **no score change**.
- Do not increase the score merely because code was changed, a commit was created, CI passed, or a deployment became live.
- Count only the three locked targets: iPhone PWA, Android phone PWA, and laptop/desktop browser CRM. Exclude tablet and paused native Android/APK/Room work.
- Keep the seven-category weighted scoring rubric in the All-in-One Completion Roadmap as the scoring authority. Reconcile the score against evidence; never estimate or inflate it.
- If a deployment is not confirmed LIVE, do not issue a post-live score report or describe the update as live. Clearly state that live verification is still pending.

The locked baseline remains **45/100 (45%)** until verified in-scope work materially changes it. This reporting rule applies after every future live repair/update, not just major milestones.

## 10. Rule changes

These rules remain locked until the user explicitly changes them. If an older document, task, test matrix, or historical note conflicts with this rule book, this rule book and the latest explicit user instruction take precedence. Do not infer permission to expand platform scope.
