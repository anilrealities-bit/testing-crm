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
- If a live release fails its health or smoke checks, stop further changes, diagnose, and restore the last verified release using a supported rollback process.
- Report the actual check/deployment status; never claim a successful test that was not run.

## Deployment-control limitation to resolve
The current Render web service is configured for automatic deployment on every MASTER commit (`autoDeploy: yes`, trigger: `commit`). GitHub Actions checks added by this policy run after a push; they do not, by themselves, prevent Render from starting a deployment first.

Therefore, a strict pre-deployment block is NOT yet technically enforced on the existing Render service. Before claiming that guarantee, change the existing Render service to deploy only after checks pass (or disable auto-deploy and deploy from a successful workflow), then verify the setting and the end-to-end release gate. Do not create a replacement service or change hosting/billing as a workaround. This infrastructure setting requires an available supported Render service-update operation or an explicitly approved manual Dashboard change.

## Rule lock
This document is the permanent BNR quality/release policy. Any future instruction or implementation must follow it unless the user explicitly changes the policy.
