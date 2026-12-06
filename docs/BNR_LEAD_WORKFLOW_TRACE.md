# BNR Lead Workflow Trace — MASTER

Last reviewed: 2026-12-07
Scope: web lead create, stage update, assignment, and persistence paths.
Status: source inspection only; no live API/database mutation or browser runtime test performed.

## 1. Lead creation

File: `web/index.html`, `submitNewLead()`.

- Creates a lead in the in-memory `STAGING_LEADS` collection.
- Creates its initial CALL activity in `STAGING_ACTIVITIES`.
- Calls `persistAllData()`, which writes properties, leads, team, activities, and attendance to browser `localStorage`.
- The initial activity used to generate its own `leadId` using a separate `Date.now()` call. This could detach the activity from the lead.
- Corrected on MASTER: one `leadId` is generated once and reused by both the lead and initial activity; activity gets its own `activityId`.
- A source-level regression test was added at `tests/lead_creation_contract.test.js` and included in `npm run test:persistence`. Runtime execution remains pending.

## 2. Lead stage update

File: `web/index.html`, `saveDossierStageUpdate()`; server: `web/server.js`, `/api/lead-actions`.

- Browser sends `CONFIRM_LEAD_UPDATE` to the authenticated server endpoint.
- Server checks assignment ownership / management role, validates forward-only stage progression, completes eligible first-contact actions, and inserts a central `STAGE_UPDATE` action.
- After server confirmation, browser mutates `lead.status`, projects the returned action into `STAGING_ACTIVITIES`, then calls `persistAllData()`.
- `persistAllData()` only writes browser localStorage; the inspected stage-update endpoint stores a lead-action history event, not a canonical full lead record.
- Result: stage history/action is central, while the lead's current stage remains in the browser-local lead collection. This is a split persistence path and does not provide cross-device canonical stage state.

## 3. Assignment / unassignment

Files: `web/index.html`, `submitLeadAssignment()`; `web/server.js`, `/api/leads/assignments`.

- Browser sends assignment changes to the authenticated server endpoint.
- Server stores assignment metadata in Supabase `lead_assignments`; history is separately stored in `lead_assignment_history`.
- Assignment endpoint explicitly documents that assignment metadata is separate from lead records.
- On reassignment, server returns `stageReset`; browser then sets the local lead stage to `NEW` and calls `persistAllData()` (browser localStorage).
- Therefore the assignment and reassignment history are centrally persisted, but the lead record/current stage is not updated in a canonical shared lead table by this endpoint.
- Current GET behavior returns all assignments to Admin and Manager; Associates see only assignments where they are the assignee. The server source comment says managers can work across the complete lead directory and no manager-team partition is used. This matches the previously approved current rule that managers are not yet team-partitioned; do not add team scoping without a new approved requirement.
- Client refreshes the assignment list after write. If refresh fails, it warns that assignment was saved but latest assignment list could not be loaded.

## 4. Current confirmed architectural gap

The lead workflow has three persistence locations/semantics:
1. Full lead record and ordinary lead edits/stage projection: browser `localStorage` via `persistAllData()`.
2. Assignment ownership and history: Supabase `lead_assignments` / `lead_assignment_history`.
3. Stage/first-contact lifecycle actions and reminders: Supabase `bnr_lead_actions`.

These are not yet one canonical lead record. Do not claim all-device live lead sync is complete.

## 5. Safe next work

1. Trace every lead edit field and delete/tombstone path, including server authorization and stale-cache reconciliation.
2. Add isolated tests for assignment stage reset, forward-only stage transitions, and action projection using synthetic IDs/data.
3. Define a canonical lead record schema and API contract before moving writes.
4. Prepare a non-destructive migration preview with counts, duplicate detection, ID mapping, and rollback plan.
5. Do not bulk migrate, delete, reseed, or change existing test records during this discovery phase.

## 6. Explicit boundaries

- MASTER branch only.
- Preserve all existing CRM UI, features, accounts, and test data.
- No APK build, APK test, or APK release until the CRM is complete.
- No paid services or billing.
- No live release without explicit approval.
- This document records source findings; it does not mean runtime, deployment, or cross-device tests passed.
