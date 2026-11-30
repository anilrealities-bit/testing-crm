# BNR persistence and AWS migration audit

Date: 2026-11-22
Branch: `aws-testing-integration`
Scope: read-only source inspection. No application code, data, or AWS resources changed.

## Confirmed storage map

| Domain | Current implementation | Migration concern |
|---|---|---|
| Employee accounts | `web/auth_store.js` reads/writes `web/employee_accounts_store.json` | Contains credential hashes and employee personal data; must be private, encrypted at rest, access-controlled, and backed up |
| Password reset requests | `web/auth_store.js` reads/writes `web/password_reset_requests.json` | Must remain server-side and private |
| Admin email notification log | `web/auth_store.js` reads/writes `web/admin_email_inbox.json` | Must be private; inspect logged fields before migration because this may include sensitive email metadata |
| Attendance/session/activity | `web/server.js` reads/writes `web/team_attendance_store.json` | File-backed persistence is vulnerable to loss on ephemeral compute; writes currently log failures rather than returning a durable-storage result |
| Active login sessions | `web/auth_store.js` uses an in-memory `Map` | All active sessions are lost on process restart; a future durable session store or re-login policy is needed |
| Property inventory baseline | `web/data_properties.js` served only after authenticated session | Static JS file is not a transactional database; protect source and preserve all current records |
| AI WhatsApp bulk-save | `POST /api/ai/bulk-save-properties` builds and returns `savedProperties` but the inspected handler does not write them to `data_properties.js` or another persistent store | This endpoint currently reports a saved list without confirmed durable persistence; must be fixed and tested separately before claiming successful import |

## Safety implications

1. Do not deploy the present file-backed stores to an ephemeral runtime and assume they are durable.
2. Do not point multiple application instances at a shared JSON file; concurrent writes can corrupt or overwrite data.
3. Do not migrate employee records, property records, passwords, or attendance until a verified backup and restore test exists.
4. Do not store credentials in Git. Use environment secrets only after a hosting target is approved.
5. Keep Brevo as the current transactional email provider. The inspected adapter uses HTTPS and `BREVO_API_KEY`; do not switch to SES or change sender/workflows in this task.
6. Keep the existing authenticated routes and authorization checks intact. Any persistence refactor must preserve identity derived from the server-side session.

## Recommended implementation sequence

**Phase A — isolated local tests (no AWS provisioning):**
- Add automated tests for JSON-store read/write, corruption handling, atomic replacement, concurrent update behavior, and restart behavior.
- Add a persistence interface with a default local JSON implementation, without changing current runtime behavior.
- Add a no-op/disabled AWS adapter scaffold that cannot connect unless explicitly configured.
- Add tests proving the Brevo adapter and login/account workflows remain unchanged.

**Phase B — data integrity:**
- Create a migration manifest with expected record counts and checksums for source data.
- Build export/import tooling with dry-run by default, schema validation, duplicate detection, and explicit operator confirmation.
- Verify round-trip counts and restore from backup before any cutover.

**Phase C — AWS only after access and cost approval:**
- Resolve the Organizations SCP with the AWS management-account administrator; do not attempt to bypass it.
- Confirm account Free Tier eligibility, region-specific pricing, budgets/alerts, and service permissions.
- Select a durable database/storage service only after its free usage is proven for this account.
- Deploy this branch to an isolated test environment only; never deploy to `main` or the production URL automatically.

## Current gate

**NO-GO for AWS provisioning or production deployment.** The account SCP blocks required service access and account-specific zero-cost eligibility has not been established. Continue only with isolated, non-provisioning code preparation and tests.
