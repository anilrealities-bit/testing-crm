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
