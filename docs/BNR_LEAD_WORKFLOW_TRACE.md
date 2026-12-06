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

## 7. Site-visit scheduling recovery — current MASTER implementation

Files: web/index.html, retrySiteVisitScheduling() and submitAddSiteVisit(); web/server.js, /api/notifications/site-visit.

- A site-visit activity retains its scheduling payload while reminder scheduling is pending.
- The activity list exposes Retry Reminders only for pending reminder scheduling.
- Retry sends the saved payload to the existing authenticated endpoint. The server lifecycle ID remains deterministic from lead ID, associate ID, and visit timestamp, so the retry reuses the same action/reminder keys.
- Success marks reminders scheduled and stores the central action reference and delivery count. Failure keeps the payload and pending status, plus a bounded error string.
- Repeat submit for the same lead/associate/visit timestamp reuses the existing activity. Legacy records without visitAt are matched by their existing displayed time.
- Submit and retry in-flight guards prevent repeated client taps from launching concurrent requests.
- CI on exact code/test commit e6f402902acdcbd9f6c1e92dea7901194ca287ac passed 28/28 tests, including browser inline-script syntax parsing.
- Browser/device behavior and actual reminder delivery remain NOT TESTED. No live deployment was performed.

## 8. Live Supabase schema inventory — read-only audit, 2026-12-07

Project inspected: bnr-crm-dev (project ref rpvyiqsogdzhczplzekt), status ACTIVE_HEALTHY. The database schema was inspected read-only; no data or schema was changed.

| Existing public table | Current rows reported | Relevance |
|---|---:|---|
| properties | 104 | Property records already have a Supabase table with JSONB data |
| employees | 4 | Durable employee records exist; this count is not the same as the historical local 54-employee dataset |
| attendance_sessions | 48 | Attendance sessions are centrally stored |
| employee_activities | 75 | Team activity records are centrally stored |
| broker_contacts | 185 | Broker contacts have durable storage |
| lead_assignments | 11 | Lead assignment metadata only |
| lead_assignment_history | 57 | Assignment history |
| bnr_lead_actions | 40 | Lead stage/action lifecycle records |
| bnr_deleted_record_tombstones | 3 | Central deletion tombstones |
| bnr_notifications | 1,468 | Central notifications |

**Critical schema finding:** The inspected public schema does **not** contain a canonical full lead-record table (no public.bnr_leads table). The existing lead_assignments and bnr_lead_actions tables are supporting workflow tables, not substitutes for a canonical lead record. This matches the source trace: full lead records still load, merge, and persist through browser localStorage.

The current applied migration history includes the lead-assignment workflow, central notification engine, persistent lead-action automation, and deleted-record tombstones, but no canonical lead-record migration. Do not create or apply a lead schema migration until the full lead field contract, access rules, preservation/merge behavior, duplicate handling, and rollback plan are documented and tested. No data migration, seed, or table creation was performed in this audit.

**Important preservation note:** Existing 104 property rows and all existing lead-related supporting rows remain untouched. The live Supabase table row counts are only a schema inventory snapshot, not proof of cross-device synchronization.

### Additional create/load/delete path findings

- Lead creation currently appends to STAGING_LEADS and STAGING_ACTIVITIES, then persists both to browser localStorage. No authenticated canonical lead-create API is present in the inspected server route list.
- loadPersistedData() merges saved local lead rows with INITIAL_VERIFIED_LEADS. Deleted IDs from local tombstones are filtered during the merge; custom leads are retained from the saved browser list. Any migration must preserve this baseline/custom merge behavior and must not mistake the 104-property Supabase count or 4 Supabase employee rows for the complete local CRM datasets.
- Lead bulk delete uses a server permission check, then POST /api/deleted-records to persist central tombstones before local removal. The tombstone endpoint records IDs and actor metadata; it is not a canonical full lead-record delete because no canonical lead table currently exists. The client also attempts legacy Firestore document deletion asynchronously when Firebase Firestore is available.
- The current full lead record and its current stage are therefore still local/browser data, while deletion tombstones, assignment metadata, and lifecycle actions are central. A migration must define how baseline IDs, custom IDs, deleted IDs, local caches, old Firestore documents, and central support tables reconcile without resurrecting deleted leads or dropping valid records.

## 9. Canonical lead-record foundation — staged on MASTER

- Design and preservation contract: `docs/BNR_CANONICAL_LEAD_RECORD_DESIGN.md`.
- Empty-table DDL draft: `supabase/migrations/202612070001_bnr_canonical_lead_records.sql`.
- Contract tests: `tests/canonical_lead_schema_contract.test.js`, included in `npm run test:persistence`.
- Proposed table uses the original text lead ID, searchable core fields, legacy owner snapshot fields, and a complete JSONB payload for unknown/custom fields.
- Existing `lead_assignments`, assignment history, `bnr_lead_actions`, and deletion tombstones remain separate and are not rewritten by this draft.
- The migration contains only additive table/index/RLS/grant DDL. It does not insert, update, delete, truncate or drop existing data.
- **Not applied to live Supabase.** The table does not exist in the inspected live schema as of the read-only audit.
- No canonical lead API or data migration has been activated. The client still uses the current localStorage source of truth.
- Current visibility rules are documented and intentionally preserved: Admin/Manager full directory; Associate sees own assigned leads. Do not accidentally add manager-team partitioning in the first canonical cutover.

## 6. Explicit boundaries

- MASTER branch only.
- Preserve all existing CRM UI, features, accounts, and test data.
- No APK build, APK test, or APK release until the CRM is complete.
- No paid services or billing.
- No live release without explicit approval.
- This document records source findings; it does not mean runtime, deployment, or cross-device tests passed.
