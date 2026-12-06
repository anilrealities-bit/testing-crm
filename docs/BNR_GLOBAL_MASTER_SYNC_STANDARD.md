# BNR Global Master Sync & Cross-Device Standard

**Status:** Permanent project standard  
**Applies:** During CRM development, final completion, and all future maintenance  
**Authority:** MASTER branch is the single source of truth

## Non-negotiable rule

Every approved change merged or committed to `master` must be implemented consistently across the BNR CRM experience on iPhone, Android phones, iPad/tablets, laptops, desktops, and other supported screen sizes. This requirement remains in force permanently, including after the CRM is declared complete.

The goal is one CRM, one feature set, one permission model, one authoritative data/backend system, and one consistent experience across devices—not separate mobile and desktop products.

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
- The device/browser/viewport combinations tested, including relevant iPhone Safari, Android browser, tablet, and laptop/desktop coverage.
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

**One MASTER. One CRM. One consistent feature set. Every supported device. Every approved update. Always.**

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

## One-word LOCK command and proactive lock suggestions

### User command
When the user says **"LOCK"** (including a clear one-word instruction in context), treat it as explicit approval to make the immediately preceding clearly identified rule, decision, or specification permanent.

- Capture the exact approved intent in the appropriate MASTER rulebook/document.
- Commit the documentation change to MASTER and verify the updated branch head and file.
- Confirm the commit and link to the user. Do not merely acknowledge LOCK in chat.
- If more than one item could reasonably be the target, ask one short clarification before committing.
- LOCK applies to the rule/decision, not automatically to implementing or deploying application code. Implementation, migrations, and live releases still follow their separate approval and safety gates.

### Assistant suggestions
During or after a substantive BNR discussion, the assistant may proactively identify a decision that would be useful as a permanent future rule and ask the user whether to lock it. Suggestions should be specific, explain the future benefit briefly, and distinguish a recommendation from an approved rule.

- Asking "Should we lock this as a permanent rule?" is a request for approval, not a lock.
- Only after the user explicitly approves (for example, by replying **LOCK**) may the rule be added to MASTER.
- Do not pressure the user or suggest locking temporary implementation details that do not need to be permanent.

### Rule status
Maintain clear status labels: **PROPOSED** until approved; **LOCKED** after the user's explicit approval and successful MASTER commit; **SUPERSEDED** only after the user explicitly approves a replacement. A chat acknowledgement alone is not evidence of a successful MASTER commit.

