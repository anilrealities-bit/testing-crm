# BNR Shared API Contract — Discovery and Safe Design

**Branch:** MASTER  
**Status:** DISCOVERY COMPLETE / CONTRACT DESIGN PROPOSED  
**Scope:** Shared web–Android identity and data boundary  
**Application code changed:** No  
**Data migrated:** No  
**Live release authorized:** No

## 1. Existing authenticated server surface (code inspection)

The current Node server in `web/server.js` contains these relevant routes:

| Capability | Existing route(s) | Current guard observed |
|---|---|---|
| Health / session | `GET /api/health`, `GET /api/auth/session` | Health public; session route inspected separately |
| Login / logout | `POST /api/auth/login`, `POST /api/auth/logout` | Login establishes web session |
| Employee registration / creation | `POST /api/auth/register-employee`, `POST /api/admin/create-employee` | Admin creation route uses admin session |
| Password change / recovery | `POST /api/auth/change-password`, `POST /api/auth/forgot-password-request`, `POST /api/auth/verify-password-reset-otp` | Authenticated change; OTP recovery flow |
| Employees / permissions | `GET /api/admin/employees`, `GET/PATCH /api/admin/control-access`, history | Admin session |
| Team session / activity | `POST /api/team/session/login`, heartbeat, logout; `POST /api/team/activity/log` | Authenticated session |
| Team profile / overview | `GET /api/team/employee-profile`, `GET /api/team/overview` | Authenticated session |
| Inventory | `GET/POST /api/properties`, bulk import, bulk delete, item mutation | Authenticated; bulk delete admin-only |
| Broker directory | `GET/POST /api/brokers`, permissions/settings and item actions | Authenticated; settings/permissions admin-only |
| Lead assignments | `GET/POST /api/leads/assignments` | Authenticated session |
| Lead actions | `GET/POST /api/lead-actions` | Authenticated session |
| Notifications | `GET /api/notifications`, site visit, push subscription, action | Authenticated for user data/actions |
| Deleted records | `GET/POST /api/deleted-records` | Authenticated session; per-action permission checks |
| Bulk delete | `POST /api/bulk-delete` | Authenticated session; per-action permission checks |

This inventory is a route-presence/guard discovery, not a claim that every route is a complete Android-ready CRUD contract. The existing web client may rely on browser cookies and web-specific response shapes.

## 2. Current identity boundary

- Web accounts and sessions are managed by `web/auth_store.js`; when Supabase session storage is configured it is used as the durable session store, otherwise the existing persistent local session store is used.
- Web sessions carry a server-resolved user identity and role. Authenticated API middleware resolves the session from the request; Android must not be allowed to submit a role or permission and have it trusted.
- Android currently authenticates against local Room records through `CrmRepository.authenticateUser()`; its local seed routine creates demo users if the user table is empty.
- Android's Firestore configuration/rules are a separate authorization surface. Firestore is not accepted as the canonical identity source by this design.
- Existing web account creation, temporary-password delivery, first-login password change, and web session behavior must remain compatible.

## 3. Proposed canonical contract (design only; not yet implemented)

### Authentication
1. Preserve the existing web login route and current email/temporary-password workflow.
2. Add a mobile-compatible authenticated session mechanism only after selecting a secure transport. Preferred direction: short-lived access token plus rotating/revocable refresh token, stored in Android's secure storage; never persist a raw long-lived bearer credential in Room or ordinary preferences.
3. Token issuance must call the same server-side credential verifier and account-status checks as web login.
4. Every request resolves the account, current role, account status, and permissions from server-side records. Ignore/reject client-supplied role, admin flags, and permission grants.
5. Logout/revocation and password change must invalidate applicable sessions consistently across web and Android.
6. Do not add a new auth provider or paid service merely to support mobile.

### Data ownership
- Server-side BNR stores remain authoritative during the migration.
- Android Room remains a local cache/offline queue, not a second independent source of truth.
- Do not import Android seed/demo users, sample properties, or sample leads into live BNR records.
- Do not replace, truncate, or re-key existing live records as part of initial synchronization.

### Record identity and synchronization envelope
Every synchronized record should carry:
- stable server-issued string `id` (not an Android auto-increment ID),
- `createdAt` and `updatedAt` in UTC ISO-8601,
- server-controlled `version` or `revision`,
- `deletedAt` tombstone when deletion is supported,
- `updatedBy` derived from the authenticated session.

Each mutation should support an idempotency key. Server acknowledgement returns the canonical record and revision. Offline writes remain queued until acknowledged; conflicts are surfaced and reconciled instead of silently overwriting newer server data.

### Permission enforcement
- The server enforces role and per-user permissions for reads and writes.
- Contact visibility is filtered server-side before sensitive phone/contact fields are returned.
- Assignment, reassignment, unassignment, deletion, restore, attendance, notification confirmation, and admin controls must retain existing web permission semantics.
- Android UI restrictions are supplementary only; they are not security controls.
- No broadening of existing permissions is part of this work.

### Initial API groups to formalize
1. `/api/mobile/session` — mobile session exchange/refresh/revoke (proposed; not present).
2. `/api/sync/bootstrap` — authenticated account profile, effective permissions, and per-domain sync cursors (proposed).
3. `/api/sync/changes?domain=...&since=...` — paginated server changes and tombstones (proposed).
4. `/api/sync/mutations` — validated, idempotent mutation batch with per-record acknowledgements/conflicts (proposed).
5. Domain endpoints for leads, properties, team, attendance, activities, and notifications should reuse existing server business logic and permission checks wherever possible; no direct database/file access from Android.

These paths are proposals, not currently available endpoints. Exact payload schemas must be written from the actual web data stores and route behavior before implementation.

## 4. Android compatibility blockers to resolve before connecting

- Android `UserRole` currently models only `ADMIN` and `SALES_AGENT`; the web system has additional role distinctions. Map roles explicitly without silently collapsing Manager into Associate.
- Android models use numeric Room IDs for properties/leads/activities/attendance; server records use their own IDs. Add separate stable remote IDs and local sync metadata via a non-destructive Room migration.
- Android `CrmDatabase` currently has `fallbackToDestructiveMigration()`; remove that destructive fallback only as part of a tested migration plan, after confirming existing schema/version and backup/restore behavior.
- Android's seed routine must be gated safely for production only after the shared login and existing-user migration are verified. Do not delete demo data from development/test builds.
- Firestore listener currently logs lead snapshot counts rather than mapping records into Room; its asynchronous write methods do not reliably await completion. Do not wire this unfinished Firestore path into production sync.
- Confirm all required domain stores and permission rules before writing any cross-device adapter.

## 5. Implementation gates

| Gate | Acceptance evidence | Status |
|---|---|---|
| Existing web behavior baseline | Login, temp-password email, password change, roles and permissions regression tests | NOT RUN in this discovery task |
| API contract extraction | Exact request/response schema and auth guard for each selected domain | IN PROGRESS |
| Mobile auth | Same account verifier, secure token lifecycle, revocation and inactive-account tests | NOT IMPLEMENTED |
| Stable remote IDs | Non-destructive Room migration and mapping tests | NOT IMPLEMENTED |
| Read-only sync | Android can fetch only authorized records; no mutation path yet | NOT IMPLEMENTED |
| Mutation sync | Idempotency, server acknowledgements, conflicts, retry/offline tests | NOT IMPLEMENTED |
| Device verification | iPhone Safari, Android, tablet and desktop feature-parity matrix | NOT TESTED |
| Release | Explicit approval, free-tier/cost check, deployment and rollback plan | NOT AUTHORIZED |

## 6. Next engineering step

Extract the exact canonical schemas and permission behavior for the existing web lead, property, employee, attendance, activity, and notification stores. Then define contract tests against those existing behaviors. Only after those tests pass should the first non-destructive server endpoint or Android adapter be implemented.

**Preservation rule:** No UI redesign, no credential workflow replacement, no data reset, no Firestore rules weakening, no paid infrastructure, and no live release as part of this design document.

## 7. Source-level schema and persistence findings (MASTER inspection)

The following findings are from the current MASTER source inspected during the continuation of this work. They describe what the code currently does; they are not a target architecture or an assertion that cross-device parity already works.

### Web/server persistence map

| Domain | Current source observed | Current shape / behavior | Cross-device implication |
|---|---|---|---|
| Employee identity | `web/auth_store.js`, `web/supabase_employee_store.js` | Employee account lookup/list/create/credential changes use Supabase RPCs when configured; otherwise the auth store has a local JSON account path. | One account verifier exists on web, but fallback modes and mobile token/session contract must be resolved before Android can share it. |
| Web sessions | `web/auth_store.js`, `web/supabase_session_store.js` | Session includes server-resolved user identity/role, device, login time and expiry. Supabase session storage is used when configured; otherwise persistent local session JSON is used. | Android must use this same verifier and a safe mobile session transport; it must not trust a client-supplied role. |
| Properties / inventory | `web/property_inventory_store.js` and `web/data_properties.js` baseline | Server reads/writes a JSON property inventory file; store validates property arrays and record IDs, and has create/update/delete/bulk-delete operations. | This is not yet a shared relational domain API. A multi-instance deployment or simultaneous writes needs a durable shared-store strategy before claiming authoritative cross-device sync. Preserve the current baseline and IDs during migration. |
| Attendance / activity | `web/team_attendance_store.json`, `web/server.js` team routes | The checked attendance file is an object with `sessions`, `activities`, and `presence` collections. Team login/heartbeat/logout/activity routes are authenticated. | This file-backed shape must be mapped field-for-field and tested for concurrent writes before any migration. Do not infer Android activity IDs are equivalent. |
| Brokers | `web/broker_connect_supabase_store.js` | Supabase tables `broker_contacts` and `broker_connect_settings`; broker data is held in a `data` JSON field, with `deleted_at` for recycle-bin state. Settings include manager/associate edit and manager delete. | Web broker records already use central Supabase storage; mobile must reuse server APIs and exact permission settings rather than the separate Android local model. |
| Notifications / lead actions | `web/notification_engine.js` | Supabase tables include `bnr_notifications`, `bnr_lead_actions`, and `bnr_push_subscriptions`; notification creation is idempotent on event/recipient conflict, and recipient updates are scoped by notification and user IDs. | Reuse the central engine and its lifecycle/escalation behavior. Mobile should not create a parallel notification store. |
| Lead assignment | `web/server.js` `/api/leads/assignments` | Supabase tables `lead_assignments`, `lead_assignment_history`, plus `bnr_lead_actions` and `bnr_notifications` for assignment lifecycle. Assignment change resets lead stage to NEW, cancels previous open first-contact tasks, closes linked notifications, and creates a new first-contact action/notification. | Assignment workflow is server-authoritative and must be called as a unit; a mobile client must not reproduce this lifecycle locally. |
| Deletion history | `web/server.js` `/api/deleted-records` | Supabase `bnr_deleted_record_tombstones`; reads are paginated and writes upsert on record type + record ID. | Tombstones are essential for preventing deleted records reappearing during sync. |
| Permission configuration | `web/bnr_control_store.js` | Role defaults include Admin/Manager/Associate distinctions and per-module actions; server checks `bnrControl.can(...)` on relevant routes. | Mobile role mapping must preserve all three roles and effective per-user overrides. UI-only restrictions are insufficient. |

### Android local model findings

- Room database version is **2** and contains `users`, `properties`, `leads`, `agent_activities`, `attendance`, and `whatsapp_inbox`.
- Android `UserRole` currently has only `ADMIN` and `SALES_AGENT`; there is no distinct Manager role in this enum.
- Android property, lead, activity, attendance, and WhatsApp inbox primary keys are local auto-increment numeric IDs (except user ID). The models currently do not expose a canonical server-issued remote ID/revision/sync state.
- `CrmDatabase` uses `fallbackToDestructiveMigration()`. This is a data-loss risk if a schema version changes without a proper migration; do not change the schema or remove the fallback without a tested, non-destructive migration and backup/restore plan.
- `CrmRepository.initializePreloadedDataIfEmpty()` seeds local demonstration users and sample properties/leads when the local users table is empty. This must remain intact for development/test behavior until a separately tested production-mode gate is designed. Never import these seed records into the live web CRM.
- `CrmViewModel` authenticates via `repository.authenticateUser()`, restores a local saved session, and drives its screens from Room flows. This is a separate local identity/data path from web login.
- `FirestoreSyncManager.startObservingLeads()` currently logs the Firestore snapshot count but does not map snapshot documents into Room. Its lead-status write uses a completion listener plus polling and returns success after the polling window without reliably awaiting the Firestore task. Its presence write also does not await task completion. These methods are not suitable as the production sync layer.
- The current source inspection found no integration of `FirestoreSyncManager` into the active `CrmViewModel` workflow. Do not treat its existence as evidence of working live synchronization.

### Explicitly unresolved schema questions

1. The canonical full lead record source and all its field definitions must be traced end-to-end from the web client, server routes, persistence adapters and Supabase schema/migrations. The assignment/action tables alone are not the full lead record.
2. Exact employee field mapping, account status transitions, Manager team scope and per-user permission overrides must be captured from the auth and control stores.
3. Attendance session/activity write ordering, duplicate prevention and concurrency semantics need tests against the current web endpoints.
4. Property JSON records need a full field inventory, stable ID audit, backup and migration design before moving to shared database storage.
5. Notification row fields, lifecycle statuses, escalation timestamps and recipient acknowledgement behavior need contract tests from the full notification engine and routes.
6. Broker JSON payload compatibility and settings behavior need tests, including recycle-bin restore and duplicate phone handling.

## 8. Updated implementation decision

**Do not implement the mobile sync endpoint or change Android Room yet.** The source inspection confirms multiple different persistence boundaries and a separate Android-local database. Building a generic sync endpoint before the canonical lead/property/attendance schemas and current permission semantics are fully traced would risk overwriting or splitting existing business data.

The next safe task is to complete the remaining schema/permission extraction and add contract tests around the existing web APIs and stores. After those tests establish the current behavior, design the migration and stable remote-ID mapping. Only then begin a read-only Android bootstrap adapter. Mutations, offline queueing and removal of any old local/Firestore path come later, behind regression tests.

### Updated gate status

| Gate | Status after this inspection |
|---|---|
| Existing web route and guard inventory | PARTIALLY EXTRACTED; domain-level contract tests still needed |
| Property persistence shape | IDENTIFIED: JSON file store; complete field inventory and migration plan pending |
| Attendance file shape | IDENTIFIED: sessions / activities / presence; exact concurrency contract pending |
| Broker persistence shape | IDENTIFIED: Supabase broker tables and JSON payload; contract tests pending |
| Notification/action persistence shape | IDENTIFIED: Supabase notification/action/push tables; lifecycle tests pending |
| Full canonical lead record schema | NOT YET TRACED |
| Android local schema and migration risk | IDENTIFIED: Room v2, numeric local IDs, destructive fallback |
| Shared mobile authentication | NOT IMPLEMENTED |
| Read-only Android sync | NOT IMPLEMENTED |
| Offline mutation queue | NOT IMPLEMENTED |
| Cross-device device/browser verification | NOT TESTED |
| Live release | NOT AUTHORIZED |

**Preservation:** This inspection changed no application code, account data, inventory records, Android database, Firestore rules, or live deployment configuration.

## 9. Further web-client trace: primary CRM records still use browser-local storage

A targeted inspection of the current `web/index.html` changed the lead-domain assessment materially:

- The main web client defines `STAGING_LEADS` and `STAGING_PROPERTIES` in the page bundle and uses browser `localStorage` keys including `bnr_crm_v3_leads` and the corresponding property/team/activity/attendance keys.
- The startup hydration path reads saved browser-local lead, property, team, activity, and attendance values, merges/normalizes them with the bundled staging baselines, and writes the resulting collections back to `localStorage`.
- Lead dashboard, pipeline, reporting and team screens read from the in-memory `STAGING_LEADS` collection.
- The server-side `/api/leads/assignments` endpoint is a separate shared assignment/lifecycle service. It stores assignment and assignment history, and creates lead-action/notification records, but this does not make the full lead record itself a centrally persisted lead entity.
- The server-side `/api/properties` endpoints and JSON inventory store are also distinct from the primary browser-local property collection used by the web UI. Their existence alone does not prove the browser UI's current edits are persisted to that server store.

**Critical conclusion:** The web CRM's primary lead/property/team/activity/attendance working collections are currently browser-local (with bundled baseline hydration), while selected workflows such as assignment, broker records, notifications, and employee authentication use separate server/Supabase persistence. Android additionally has its own Room database. The system therefore does not yet have one authoritative shared data source for all business domains.

### Revised priority and safety gate

1. Trace each primary web UI create/edit/delete action to its actual save/load path, and identify whether any server API is called or whether the change remains in localStorage.
2. Capture the exact object keys and baseline/merge behavior for leads, properties, team, activities and attendance without copying live user record values into documentation.
3. Design a safe export-and-reconciliation step for each browser-local dataset before any central migration. Existing browsers may hold valid business edits not present in the checked-in baseline or server files.
4. Do not replace localStorage reads/writes or seed hydration in a single cutover. First add a backup/export, reconciliation preview, stable IDs, and dual-read/controlled-write migration with rollback.
5. Treat every current browser-local copy as potentially containing unique business data until a verified cross-device inventory proves otherwise. Never overwrite it with an empty server response or stale bundled baseline.
6. Build contract tests for the existing web behavior and preservation of the browser-local records before implementing central CRUD or Android sync.

This is now the first implementation priority: **protect and reconcile existing browser-local business data before selecting the canonical shared store.** No application code or live data was changed by this inspection.

## 10. Save-path trace for primary web workflows

A targeted source trace now distinguishes browser-local saves from workflows that also call server APIs:

| User workflow | Current observed save path | Assessment |
|---|---|---|
| New lead creation (`submitNewLead`) | Adds lead and initial activity to `STAGING_LEADS` / `STAGING_ACTIVITIES`, then calls `persistAllData()`, which writes browser localStorage. | **Browser-local only in the traced handler.** No central full-lead create call is made here. |
| Lead stage / ordinary lead edits | Main screen reads and mutates the in-memory `STAGING_LEADS` collection; broad persistence helper writes it to localStorage. | Must trace each edit handler individually; do not assume assignment API is the lead-record store. |
| Lead assignment | Calls the central assignment endpoint and loads assignment scope/history. | Shared assignment lifecycle exists, but it is not the complete canonical lead record. |
| Schedule follow-up / site visit activity | Adds activity locally in memory, then calls `persistBnrLeadAction(...)`; the central lead-action/notification service is involved. | Hybrid: central action record plus local activity projection. Reconciliation and ID mapping need tests. |
| Generic activities | `persistAllData()` writes `STAGING_ACTIVITIES` to localStorage; some activity handlers separately call the lead-action service. | Mixed persistence; each action type needs explicit mapping and idempotency tests. |
| New property (standard form) | Calls `POST /api/properties`; after server confirmation adds to `STAGING_PROPERTIES` and writes localStorage. | Server-confirmed create plus browser cache; verify the server JSON store is the same ID/record source used by all reads. |
| Edit property | Calls `PUT /api/properties/:id`; on failure restores the in-memory original; on success writes localStorage. | Server-confirmed update plus browser cache. Need read-after-write and cross-device tests. |
| Delete property | Calls `DELETE /api/properties/:id`, also marks a browser-local deleted-ID set and writes local cache. A legacy Firestore delete is attempted best-effort. | Multiple persistence/deletion paths; migration must reconcile tombstones and prevent deleted records reappearing. |
| AI/WhatsApp extracted property save | Calls `POST /api/ai/bulk-save-properties`; on success adds server-returned records to in-memory inventory and localStorage. | Server-confirmed import path; separately test against standard property CRUD and duplicates. |
| Team attendance/timeline | Dedicated `loadTeamAttendanceAndTimelineStorage()` and `persistTeamAttendanceAndTimelineStorage()` use localStorage. | Browser-local view history exists in addition to the server-side attendance JSON/API path; reconcile before centralization. |
| Notification preferences | Device/browser localStorage key `bnr_notification_preferences_v1`; push subscription registration/removal calls the server. | Correctly device-specific preference/subscription data; do not mistakenly migrate device permission state as shared employee business data. |
| Central notifications and lead actions | Reads `/api/notifications` and `/api/lead-actions`; maps server actions into `STAGING_ACTIVITIES`, then calls `persistAllData()`. | Central records are projected into a local cache alongside other activities; test refresh ordering and duplicate suppression. |

### Specific defects/risks to test before any migration

1. **Lead ID mismatch risk:** `submitNewLead()` calls `Date.now()` separately when creating the lead ID and the initial activity's `leadId`. These values can differ, leaving the initial activity detached from the lead. This is a source-level risk; reproduce in a controlled test before fixing.
2. **False completeness risk:** `persistAllData()` is a localStorage write helper, not a central persistence operation. Its name must not be interpreted as a server save.
3. **Property split-brain risk:** property CRUD calls server APIs, while the page also hydrates/merges localStorage and has a legacy Firestore property read/delete path. Need an authoritative source decision and compatibility tests before removing any path.
4. **Attendance split-brain risk:** attendance session records and activity/timeline records exist in multiple local and server representations. Need stable IDs, ownership, and duplicate-safe merge tests.
5. **Delete reconciliation risk:** browser deleted-ID sets, server deleted-record tombstones, JSON inventory deletion, and legacy Firestore cleanup must be reconciled so that stale caches cannot resurrect records.
6. **Device-local settings distinction:** notification permission and push-subscription state belong to each device/browser; shared notification events and acknowledgements belong to the central server. Keep these separate in the data model.

### Immediate next safe engineering task

Create non-mutating contract tests and pure extraction/normalization tests around:
- lead creation payload shape and a single stable generated lead ID shared by its initial activity;
- property create/update/delete API request and response behavior;
- localStorage merge rules for the 104-property baseline and custom records;
- activity projection from central lead actions without duplicate IDs;
- attendance/timeline merge and stable identifiers;
- tombstone precedence over stale local copies.

Do not modify the live handlers yet. First reproduce the lead/activity ID issue and establish test fixtures from synthetic records only. No real business data should be copied into test fixtures.

## 11. Attendance and central-action write semantics

The attendance client trace confirms that login, heartbeat, and logout currently mutate local browser collections first and call the corresponding `/api/team/session/*` endpoint asynchronously without awaiting or checking the response. Failures are swallowed. This means the local UI can record a session while the central server has rejected or missed the write; it is not a durable offline queue with server acknowledgement.

- Login: local session + attendance row + timeline entry are created, then `POST /api/team/session/login` is fire-and-forget.
- Heartbeat: local session heartbeat/duration is updated and persisted, then `POST /api/team/session/heartbeat` is fire-and-forget.
- Logout: local session and attendance row are closed, then `POST /api/team/session/logout` is fire-and-forget.
- Team session and timeline collections are separately persisted to browser localStorage; attendance summary rows are written through the general localStorage persistence helper.
- The server attendance store and these browser collections therefore need reconciliation tests and server acknowledgement handling before they can be treated as one reliable attendance source.

Lead assignment loading fetches assignment rows, employees, and history; it does not fetch canonical lead records. Assignment mutations send the lead ID/name/stage metadata and rely on the server assignment lifecycle. The actual lead record remains the browser's `STAGING_LEADS` collection in the traced client.

Central notification reads and lead-action reads are awaited; READ/CLOSED/ACTION_COMPLETED updates are also awaited and report failure to the user. This is a stronger server-confirmed pattern than the current attendance fire-and-forget writes and is a useful reference for future client API adapters.

### Contract-test priorities, refined

1. Attendance server rejection/network timeout must not be reported as a confirmed central save; define explicit pending/acknowledged/failed states.
2. Repeated login/heartbeat/logout requests must be idempotent by stable session/operation ID, not only by a local “active session” lookup.
3. Server session records and browser attendance rows must reconcile by a shared stable session ID and employee ID.
4. Lead assignment GET must never be used as a substitute for fetching the canonical lead record.
5. Notification acknowledgement responses should remain the model for explicit success/failure handling, while keeping per-device push permission/subscription state separate.

No runtime behavior was changed by this source trace.

