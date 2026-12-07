# BNR CRM — Permanent Quality & Release Rule

Status: LOCKED POLICY — MASTER
Scope: Every future feature, repair, UI change, backend change, dependency update, and release.

## Non-negotiable preservation rules
- Work on the existing `master` branch only. Do not create feature branches.
- Preserve existing CRM UI, theme, working workflows, authentication, permissions, data, email delivery, media, and integrations unless the user explicitly approves a specific change.
- Supported device scope is iPhone, Android, and laptop/desktop. Tablet is out of scope.
- Keep the permanent operating budget at ₹0. Do not introduce paid services, plans, or usage without explicit approval.
- Do not report a change as live or verified until the relevant deployment and checks have actually completed.

## Mandatory automated checks
Every code change must pass the GitHub Actions workflow `.github/workflows/bnr-master-quality-gate.yml`:
1. Parse every first-party browser JavaScript file.
2. Parse every inline JavaScript block embedded in `web/index.html`.
3. Verify critical login and application entry-point markup/handlers remain present.
4. Run persistence and authentication regression tests.
5. Run AI engine regression tests.

The same checks must be expanded when new critical modules or user journeys are introduced. A feature is not considered verified merely because it compiles.

## Deployment gate
- The existing Render service must use `After CI Checks Pass` for Auto-Deploy.
- Render Health Check Path must remain `/api/health`.
- The live health endpoint must return HTTP success and JSON `status: ok`.
- The deployed commit must match the intended MASTER commit.
- Do not create a replacement service or change hosting/billing as a workaround.

## Post-deploy smoke test and recovery
- Workflow: `.github/workflows/bnr-post-deploy-recovery.yml`.
- It waits for the exact target MASTER commit to become live, checks the homepage (HTTP 200) and `/api/health`, and on a failed smoke test requests Render rollback to the most recent prior successful deploy.
- It verifies that the rollback deployment becomes live and that the health endpoint recovers. A requested rollback is not considered complete until this verification succeeds.
- This workflow requires a GitHub Actions secret named `RENDER_API_KEY`. The Render API key must be restricted to the BNR workspace and have Deploys: Read and Run permissions (Run is needed to trigger rollback).
- Until that secret is configured, post-deploy automatic smoke testing and rollback are NOT active. The workflow reports this as skipped; do not claim automatic rollback is enabled.
- Never paste the API key into chat, source files, logs, or commits. Add it only through GitHub repository Actions secrets.
- Render rollback API calls do not disable Auto-Deploy. Keep the CI-gated deployment setting in place and manually verify the recovered deployment before further releases.

## Manual/live acceptance before declaring a release verified
- Confirm the deployed page renders, with no blank-screen/startup failure.
- Verify Admin, Manager, and Associate sign-in using approved test accounts; never store or print passwords in logs.
- Verify the login form, account creation, password recovery, and session restoration.
- Verify critical workflows affected by the change.
- Check responsive behavior on iPhone Safari, Android Chrome, and laptop browsers.
- Confirm the deployed commit matches the intended MASTER commit.

## Failure handling
- A failing automated check means the change is not approved for release.
- Do not bypass or weaken a failing test just to obtain a green result.
- Keep the last known-good release identifiable and available for recovery.
- If a live release fails its health or smoke checks, stop further changes, diagnose, and restore the last verified release using the supported Render rollback API workflow.
- Report the actual check/deployment status; never claim a successful test that was not run.

## Rule lock
This document is the permanent BNR quality/release policy. Any future instruction or implementation must follow it unless the user explicitly changes the policy.
