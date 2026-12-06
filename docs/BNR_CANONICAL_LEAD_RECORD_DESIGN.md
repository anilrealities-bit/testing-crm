# BNR Canonical Lead Record — Data Contract & Safe Migration Plan

Status: **DESIGN BASELINE — MASTER ONLY; NOT LIVE-APPLIED**  
Reviewed: 2026-12-07  
Scope: Full lead record authority, API contract, role visibility, reconciliation and rollback.

## 1. Verified current source-of-truth split

- Full lead objects are held in `STAGING_LEADS` and browser key `bnr_crm_v3_leads`.
- Startup merges local saved rows with `INITIAL_VERIFIED_LEADS`; locally deleted IDs are filtered through the local deleted-ID set.
- New lead creation appends to `STAGING_LEADS` and persists via `persistAllData()`. It does not currently call a canonical lead API.
- The Add Lead form captures client name, phone, email, requirement type, budget, preferred location, source, assigned employee, initial stage and requirement details. Current legacy creation still reads email and source without including them in its lead object; the canonical API accepts and preserves these values.
- The currently observed lead object properties used by the client include: `id`, `clientName`, `req`, `budget`, `location`, `agentId`, `agentName`, `status`, `phone`, `image`, `carpetArea`, and `carpetSize`. Other properties may exist in custom/imported records.
- Existing Supabase support tables include `lead_assignments`, `lead_assignment_history`, `bnr_lead_actions`, and `bnr_deleted_record_tombstones`; none stores the complete lead record.
- Current live public schema has no `bnr_leads` table. Current source count and live database count are different concepts and must not be conflated.

## 2. Canonical table contract (staged migration)

Migration file: `supabase/migrations/202612070001_bnr_canonical_lead_records.sql`.

| Column | Purpose |
|---|---|
| `id text primary key` | Preserve existing IDs verbatim; no UUID conversion |
| `client_name` | Indexed/searchable client display name |
| `phone`, `email` | Indexed/accessible contact fields; masking remains a server response policy |
| `requirement`, `budget`, `location`, `lead_source` | Core CRM fields used by current create form and cards |
| `status` | Current stage projection |
| `legacy_agent_id`, `legacy_agent_name` | Original lead object's agent fields; not the authoritative assignment after an explicit assignment exists |
| `data jsonb` | Complete original lead object, including unknown/custom/imported fields, to avoid lossy conversion |
| `created_by`, `updated_by` | Actor audit identifiers |
| `created_at`, `updated_at`, `version` | Server timestamps and optimistic concurrency contract |

No foreign keys are imposed on employee/property IDs because existing lead references may not match the smaller currently provisioned employee directory. No uniqueness rule is imposed on phone: a client may legitimately have multiple requirements/leads.

The migration is DDL-only and creates an empty table. It enables RLS, revokes direct browser-role access, and grants table access only to the existing server-side `service_role`. It has **not** been applied to Supabase.

## 3. Ownership and assignment precedence

1. `lead_assignments` is authoritative for current explicit assignment if a row exists, including an explicit unassigned row.
2. If no assignment row exists, the original `legacy_agent_id` / `legacy_agent_name` from the lead record is the compatibility fallback.
3. `lead_assignment_history` remains the assignment audit trail.
4. Reassignment continues to reset the lead's canonical stage to `NEW`; this must be written atomically with the assignment and stage-reset action before the new flow is enabled.
5. Do not silently change current role visibility in this migration: source inspection says Admin and Manager can access the full lead directory; Associates see only leads assigned to their own ID. Manager-to-team partitioning is not currently active and must not be introduced as an accidental side effect.
6. Server session role/ID is authoritative. Never accept client-supplied role, actor ID, owner ID, or permission flags as proof of authorization.

## 4. Authenticated API routes (server-wired; legacy client remains unchanged)

- `GET /api/leads`: authenticated list. Server filters by role/assignment before returning rows; returns canonical fields plus a compatibility projection using the current camelCase client keys. Tombstoned leads are excluded.
- `GET /api/leads/:id`: authenticated detail with the same role/assignment gate and tombstone exclusion.
- `POST /api/leads`: create. Validate required client name; preserve supplied email/source and unknown JSONB fields; require a stable ID or `Idempotency-Key`; repeated submissions with the same ID return the existing record. Initial activity creation is not yet part of this route.
- `PATCH /api/leads/:id`: update allowlisted non-stage fields with expected `version`; reject stale writes with HTTP 409. Stage/status changes are deliberately rejected until they can be coordinated with `bnr_lead_actions` and stage-reset events.
- `DELETE /api/leads/:id`: not exposed by this API yet. Existing deletion continues through the legacy Admin/permission-controlled tombstone route; no hard-delete route is added.
- `POST /api/leads/reconciliation-preview`: Admin-only, accepts baseline/local snapshots plus optional canonical rows, assignments, actions and tombstones; returns an in-memory preview only. It enforces a 1 MB request cap and does not read/write Supabase or mutate the supplied snapshots.

All routes must require the existing authenticated server session and use the server-side service key. Do not add direct anon/authenticated table policies or put service credentials in browser code.

## 5. Reconciliation rules before any data migration

- Snapshot the complete source sets before writing: baseline array, each available browser localStorage lead list, local deleted-ID/tombstone keys, central lead assignments/history/actions, central tombstones, and any legacy Firestore lead documents.
- Preserve IDs as-is. Do not generate replacement IDs for existing leads.
- Merge by exact lead ID only. Never deduplicate by phone/name; multiple legitimate leads may share a contact.
- For a baseline ID, retain baseline defaults and overlay the user's saved record exactly as the existing `mergeAndNormalizeAllLeads()` behavior does, except that existing tombstones always suppress the record.
- For a custom ID, preserve the complete saved object in JSONB. Do not discard unknown fields.
- Existing tombstones win over stale browser caches and Firestore copies. A deleted record must not reappear during sync.
- An explicit `lead_assignments` row wins over legacy `agentId` values; absence of a row preserves legacy ownership. An explicit unassigned row must not be mistaken for “no assignment row”.
- Stage precedence must be reconciled from the canonical record plus ordered `STAGE_UPDATE`/`STAGE_RESET` actions. Reassignment reset is authoritative when newer than the last stage update.
- Do not import demo/reference records twice. The baseline array is one source set, not a second independent copy to append.
- Detect duplicate IDs, malformed IDs, missing names, unknown stages, conflicting timestamps and orphaned assignment/action/tombstone rows. Produce a dry-run report; unresolved conflicts block migration.
- Keep the browser localStorage copy intact as a rollback/cache snapshot until canonical read/write parity is proven.

## 6. Rollout gates and rollback

1. Complete field inventory and tests (this document and contract tests).
2. Review the staged DDL and security grants.
3. Obtain a fresh backup/snapshot and dry-run reconciliation counts; compare source totals by ID.
4. Apply the empty-table migration only after explicit approval; do not bulk import as part of the DDL.
5. Implement authenticated APIs and test with synthetic records only. (Initial server routes are now implemented; client cutover remains gated.)
6. Shadow-read and compare API results against local data without changing the UI's source of truth.
7. Pilot dual-write with idempotency and version conflict handling; never report success if either required store write failed.
8. Switch reads only after parity checks across admin, manager, associate and devices.
9. Keep local cache and old source snapshots through the rollback window. Rollback means switching reads/writes back to the last known-good path; do not drop the new table or erase rows.

**Hard stop:** Any count mismatch, unresolved duplicate ID, missing tombstone, permission leak, failed write parity, or unverified device behavior blocks cutover. No destructive cleanup or live release is authorized by this design.

## 7. Current implementation status

- Source/role/schema audit: completed.
- Canonical DDL draft on MASTER: committed as `f6bd95cf42a3b6e0bf49275b2d77b001e97eea5c` (staged only; not live-applied).
- Contract suite: 8 focused checks included in `npm run test:persistence`; exact MASTER commit `6bcb9c25689d049a54f510af36317d036cc03664` passed GitHub Actions run `47699381879` (36/36 total persistence tests). This verifies source contracts only; it does not execute SQL against Supabase.
- Live Supabase schema changes: **NOT APPLIED**.
- Data migration: **NOT STARTED**.
- Canonical API: **PARTIALLY IMPLEMENTED** — authenticated server-side list/detail/create/update routes exist in `web/canonical_lead_api.js`; routes are isolated from the legacy UI and use the server-side service key only. No client read/write switch is enabled.
- Shadow-read, cross-device and device tests: **NOT TESTED**.
- Read-only reconciliation engine and Admin-only `POST /api/leads/reconciliation-preview` endpoint: implemented; accepts supplied snapshots only and performs no database calls or writes.
- Backup & Recovery includes an explicit Admin-only **PREVIEW LOCAL LEAD SNAPSHOT** control and a separate **DOWNLOAD SAFE DRY-RUN REPORT** action. Both send the browser baseline, saved lead records and local lead tombstones to the same-origin server for in-memory analysis; central assignments, stage actions and lead tombstones are read server-side. The preview is not persisted, and the download contains metadata only. Neither action imports records or modifies localStorage.
- Live Supabase migration: **NOT APPLIED**; until the table exists, canonical routes fail closed with HTTP 503.
- Synthetic API/reconciliation tests: **69/69 persistence tests passed** on exact MASTER code/test commit `cc44ad6b12acad6c5e5dfe1a73221b78a6ce01ce`; GitHub Actions run [47702210998](https://github.com/anilrealities-bit/testing-crm/actions/runs/47702210998). The added tests cover Admin authorization, 401 rejection before body processing, malformed JSON, missing arrays, 1 MiB body limit, safe auth failure, central source authority, fail-closed central reads, server-only service credentials, explicit minimal table columns and no database writes. Tests cover role visibility, authoritative assignments, lowercase tombstone semantics, stable-ID retries, ownership spoof prevention, optimistic version conflicts, blocked stage writes, fail-closed behavior, exact-ID merge, custom-field preservation, stage/action precedence, tombstones and blocking conflicts. This is synthetic CI evidence only; no live DB/device runtime test was performed.

## 8. Locked metadata-only dry-run report

- Admin-only `POST /api/leads/reconciliation-report` reuses the same authenticated, read-only reconciliation pipeline and 1 MiB request cap. It is excluded from the canonical `/api/leads/:id` route matcher.
- The browser submits the current baseline lead objects, saved lead objects and local lead tombstones only after the Admin explicitly clicks **DOWNLOAD SAFE DRY-RUN REPORT**. The panel states plainly that those submitted lead objects can contain client contact details and are sent to the CRM server for in-memory analysis. Central assignments, stage actions and lead tombstones are fetched server-side using server-only credentials.
- The downloaded JSON is strictly metadata-only: lead IDs, aggregate counts, per-record decision/readiness/source/version/conflict codes, conflict codes and source timestamp ranges. It excludes client names, phone numbers, email addresses, notes, full proposed lead objects, and raw conflict messages.
- The response is a no-store JSON attachment. No report is written to disk or database on the server; no snapshot is persisted, imported or used to mutate CRM data. Central-source failure blocks the report rather than producing a partial artifact.
- Admin session verification occurs before request-body processing. Client role checks only control UI visibility; the server session is authoritative. The request size cap remains 1 MiB.
- The browser download creates a temporary object URL and revokes it after triggering the download. No report content is written to browser localStorage.
- The report is diagnostic only. It does not authorize or perform the canonical table migration, lead import, shadow-read, dual-write, client cutover or deployment.

**Verification**
- GitHub Actions [47702644003](https://github.com/anilrealities-bit/testing-crm/actions/runs/47702644003) passed on exact MASTER code/test commit `e82835fc1dcc4ce63b300d45fb0228ddf8d99694`: persistence suite **72/72 passed**.
- Coverage includes metadata-only report redaction with synthetic PII canaries, source timestamp ranges, attachment/no-store headers, Admin authorization, fail-closed central reads, browser action syntax and route isolation.
- No real staff/customer snapshot was submitted; no live lead rows were read or changed by the report workflow. No browser/device download verification or deployment was performed.
- Overall All-in-One CRM completion remains **50/100%**; this diagnostic/export capability does not establish canonical lead cutover or cross-device parity.

## 9. Fresh live migration gate check — 2026-12-07

A second read-only inspection was performed against Supabase project `bnr-crm-dev` (`rpvyiqsogdzhczplzekt`) after the latest MASTER test update.

- Project status: `ACTIVE_HEALTHY`; Postgres 17.12.
- `public.bnr_leads`: **absent** from the live public schema.
- Applied migration history: latest recorded migration is `20261206141136_create_bnr_deleted_record_tombstones`; the staged canonical lead migration `202612070001_bnr_canonical_lead_records` is **not applied**.
- Current live supporting table counts at inspection: `lead_assignments=11`, `lead_assignment_history=57`, `bnr_lead_actions=40`, `bnr_deleted_record_tombstones=3`.
- Other observed live counts: `properties=104`, `employees=4`, `attendance_sessions=48`, `employee_activities=75`, `broker_contacts=185`, `bnr_notifications=1522`.
- These are live database counts only. They are not the browser's complete lead inventory and must not be used as a lead import count.

Latest exact MASTER test commit: `b43adf0428afd652bb4ee5012a2a5e9ced9c5c1e`.
GitHub Actions run [47705488044](https://github.com/anilrealities-bit/testing-crm/actions/runs/47705488044) completed successfully: `npm run test:persistence` reported **75/75 passed, 0 failed**. The commit adds three synthetic canonical API tests for cross-owner edit denial, tombstone edit denial, and an assigned Associate's allowed versioned edit.

**Gate decision: HOLD — DO NOT APPLY DDL OR IMPORT DATA YET.** The canonical table is still absent, and no complete live browser snapshot/reconciliation report has been reviewed. The next required evidence is an Admin-generated safe dry-run report from the actual CRM browser source, followed by count/ID/conflict review. This report is metadata-only; the separate preview is required to inspect full proposed records, and should be handled only through the Admin-only in-memory preview. Any actual migration remains a separate approval step.

No Supabase schema or data was changed during this check. No live CRM deployment or device verification was performed.
