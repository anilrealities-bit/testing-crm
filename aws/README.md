# BNR AWS Testing Integration — Safety Plan

## Scope and preservation rules

- This branch is `aws-testing-integration`; do not merge into `main` or deploy to production without explicit approval.
- Preserve the existing CRM UI, login and role permissions, intro media, Brevo transactional email flow, and all inventory/team/attendance data.
- Testing budget is strictly ₹0. Do not create billable resources or enable billing. Stop if Free Tier eligibility or cost cannot be confirmed.
- Never commit AWS credentials, Brevo API keys, passwords, session tokens, or production data.

## Verified AWS account state (2026-11-22)

- STS identity check succeeded.
- S3 ListBuckets succeeded and returned zero buckets.
- IAM authorization details were readable; the active role has broad IAM permissions in its attached policy.
- AWS Organizations SCP explicitly denies EC2 DescribeRegions, Glue GetDatabases, Athena ListWorkGroups, and S3 Control GetPublicAccessBlock.
- Attempts to inspect the SCP and its targets were denied. The current role cannot detach or edit the organization policy.
- Cost Explorer reported $0 estimated unblended cost for 2026-11-01 through 2026-11-22. This is historical/current-to-date information, not a guarantee of future free usage.
- No AWS resources were created, changed, or deleted during diagnostics.

## CRM architecture findings

The current Node.js server starts with `node web/server.js`. The application currently persists employee accounts, password reset requests, admin email log records, and attendance/session activity to local JSON files. This storage must not be treated as durable on an ephemeral compute host.

The existing email adapter uses the Brevo HTTPS API and reads `BREVO_API_KEY` from the environment. Keep this adapter and the current sender/workflow intact; do not replace it with AWS SES as part of this testing change.

## Required AWS access before deployment

An authorized AWS Organizations management-account administrator must review the applicable SCP and allow only the specific services/actions required for the approved test architecture. Do not remove the SCP blindly and do not attempt to bypass it.

Before provisioning, verify:
1. Account Free Tier eligibility and service-specific free usage in the AWS Billing console.
2. Budgets/alerts and payment/billing safeguards available to this account.
3. The exact region and service-level pricing for the proposed resources.
4. Whether the SCP permits the required service APIs.

If any item cannot be verified as zero-cost, do not provision.

## Proposed staged architecture (not provisioned)

1. **Compute:** choose a free-eligible test runtime only after current account eligibility and pricing are confirmed.
2. **Persistent data:** evaluate a private, encrypted persistence option for JSON-store migration. Do not create a public S3 bucket. Do not migrate until backups, schema validation, rollback, and record-count checks are ready.
3. **Secrets:** inject credentials through the host's secret/environment mechanism; never store them in Git.
4. **Email:** retain Brevo via `BREVO_API_KEY`; verify delivery independently.
5. **Release:** deploy only this feature branch to an isolated test environment. Keep `main` and the current live deployment untouched.

## Go / no-go

**Current status: NO-GO for AWS provisioning/deployment.** The SCP blocks key service discovery/inspection, and future free usage is not proven. Safe code preparation and read-only diagnostics may continue on this branch.