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

## Step 5 — Deployment & Live Verification (canonical order)

The following five checks must be completed in this exact order for every release. This order supersedes any informal or older sequencing of these verification activities.

1. **MASTER Quality Gate:** Run the mandatory GitHub Actions quality and regression checks against the intended MASTER commit. A failed or incomplete gate blocks deployment.
2. **Pre-deployment Live Health Check (non-blocking diagnostic):** Attempt to check the currently running homepage and `/api/health` for HTTP success and JSON `status: ok`, and record the live commit SHA when available. If unhealthy or unreachable, record FAIL/PENDING with evidence and continue to deployment after the mandatory MASTER Quality Gate; do not claim this diagnostic passed.
3. **Render Deployment:** After the mandatory MASTER Quality Gate passes, allow the existing CI-gated Render service to deploy the intended MASTER commit. The pre-deployment health diagnostic does not block deployment. Confirm the deployment reaches a completed/live state.
4. **Post-deployment Verification & Tests:** Verify that the exact deployed Render commit SHA matches the intended, approved MASTER commit SHA. Then verify the newly deployed homepage returns HTTP 200, `/api/health` returns HTTP success with JSON `status: ok`, and run the relevant smoke tests and affected CRM workflows. If any check fails, stop and follow the post-deploy recovery procedure; do not continue to device acceptance.
5. **Actual Device Testing:** Test the affected live user journey on the relevant supported devices: iPhone Safari, Android Chrome, and laptop/desktop browsers. Record only tests actually performed; never claim device verification without real-device evidence.

A release is not fully verified until all five checks pass. Report each check separately as PASS, FAIL, or PENDING. A green deployment indicator alone does not establish a passing SHA, health check, smoke test, or device test.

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
- A failing mandatory automated Quality Gate means the change is not approved for release. A failed or unavailable pre-deployment health diagnostic is recorded but does not block deployment; post-deployment health/smoke failures still require stopping and recovery.
- Do not bypass or weaken a failing test just to obtain a green result.
- Keep the last known-good release identifiable and available for recovery.
- If a live release fails its health or smoke checks, stop further changes, diagnose, and restore the last verified release using the supported Render rollback API workflow.
- Report the actual check/deployment status; never claim a successful test that was not run.

## Rule lock
This document is the permanent BNR quality/release policy. Any future instruction or implementation must follow it unless the user explicitly changes the policy.

## Permanent successful repair workflow — Gemini/GitHub bridge

This is the mandatory workflow for future CRM repairs and feature work. It is based on the successful December 8, 2026 notification-enable repair.

1. Start from the current MASTER commit and inspect the real source files, relevant tests, runtime logs, and configuration. Diagnose the root cause before editing. Do not guess from screenshots alone.
2. Use the existing GitHub Gemini workflow to delegate implementation. Give Gemini a precise task: repository, MASTER-only restriction, exact failure evidence, relevant files, preservation constraints, minimal scope, tests, release requirements, and required final report. The owner has authorized Gemini to commit directly to MASTER after the mandatory Quality Gate; no per-change approval is required.
3. Preserve the existing CRM. Make the smallest safe correction. Do not redesign, rebuild, replace services, change unrelated modules, weaken authentication/authorization, bypass consent, skip tests, or fake a successful response.
4. Accept a valid machine-applicable patch response or an explicit `no_patch_required` result when the requested outcome is already satisfied. Prefer complete updated file content when patch application has previously failed. Inspect patch-application results; never blindly apply malformed output.
5. If the Gemini bridge itself fails, diagnose and repair the bridge separately, run its checks, and only then retry the original task. Do not confuse bridge failures with application-code failures.
6. Add a focused regression test for every repaired root cause when the test setup supports it. Keep all existing quality checks enabled. The BNR MASTER Quality Gate is mandatory; a failed or unrun gate blocks release.
7. Gemini may commit and push task-scoped source changes directly to the existing MASTER branch after the mandatory Quality Gate passes; no per-change owner approval is required. Do not create branches, force-push, reset, or bypass the gate. Gemini must not modify `.github/workflows/**`, `BNR_RULEBOOK.md`, secrets, or repository security controls; those governance changes remain owner-controlled.
8. Deploy only through the existing Render CI-gated workflow. Verify the exact deployed commit SHA and /api/health. Report code changes, tests, deployment, runtime/API checks, and real-device verification as separate statuses.
9. Test the affected journey on the relevant supported devices (iPhone, Android, laptop). Never claim real-device success without user/device evidence. If a required runtime secret or setting cannot be inspected through authorized access, report the exact action needed; never invent or expose secrets.
10. Keep the ₹0 budget, existing service, current security posture, CRM data, UI/theme, login, permissions, email, integrations, and all unaffected workflows intact. Stop on an unexpected regression and recover using the established release policy.

### Notification enable-flow preservation lock
- The working iPhone notification enable flow verified by the user on December 8, 2026 is a protected, known-good workflow.
- Preserve the current notificationEngine.pushDelivery export and its vapidKeys() access path, the existing VAPID configuration, authenticated server-session ownership of subscriptions, per-user/per-device subscription behavior, service-worker registration, permission/consent handling, server-side subscription persistence, and central notification delivery/lifecycle.
- Do not replace this flow, reimplement it, remove its regression assertion, alter its VAPID algorithm/configuration, or change its permission/authentication semantics as part of unrelated work.
- Any future change that touches notification registration or delivery must first inspect and run the notification-specific regression checks, then the full BNR MASTER Quality Gate, and finally verify the deployed API and the affected real-device journey. A passing build alone is not sufficient.
- The user-confirmed working behavior is the baseline. If a proposed change risks breaking it, stop and explain the risk before changing code.
