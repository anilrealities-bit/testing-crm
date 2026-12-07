# BNR CRM — Gemini Read-Only Audit Order

**Task ID:** BNR-AUDIT-2026-12-07-01  
**Repository:** https://github.com/anilrealities-bit/testing-crm  
**Audit branch:** `gemini-audit/read-only-2026-12-07`  
**Baseline:** Latest `master` snapshot at the time this branch was created.

## Objective
Perform a complete, evidence-based, READ-ONLY audit of the existing Bombay Nest Realities CRM. This branch exists only to exchange audit instructions and reports. The production source of truth remains `master`.

## Absolute restrictions
- Do NOT edit, create, delete, rename, format, or regenerate application/source/config/test files.
- Do NOT commit application changes, push code changes, deploy, merge, open a pull request, or change GitHub/Render settings.
- Do NOT create additional branches.
- Do NOT modify `master` or any production data.
- Do NOT add paid services, billing, paid AI credits, or any cost. Preserve the permanent ₹0 rule.
- Do NOT claim a feature works merely because a button, screen, endpoint, or code stub exists.
- Do NOT guess. Mark anything not directly verified as NOT TESTED or UNKNOWN.
- Do not expose secrets, passwords, tokens, API keys, personal data, or credentials in the report. Identify secret locations by file/path and redact values.

## Preservation requirements
The existing CRM must be preserved in full: current UI/design/theme, modules, backend, login/accounts/roles/permissions, intro video/music/animations, email/temporary-password flow, integrations, and all existing data. Supported devices are iPhone Safari, Android Chrome/home-screen PWA, and laptop/desktop. Tablet is out of scope.

## Audit scope
1. Identify exact `master` HEAD SHA and compare it with this branch's base snapshot.
2. Map architecture, entry points, modules, APIs, server routes, data stores, and dependencies.
3. Audit authentication, session restoration, role enforcement, account creation, password reset, and authorization boundaries.
4. Audit persistence and data integrity for leads, properties, employees, attendance, brokers, notifications, settings, and all other modules.
5. Audit cross-device synchronization, offline behavior, retries, conflict handling, and recovery.
6. Audit email/SMTP and temporary-password delivery without revealing secrets.
7. Audit notification scheduling, delivery, acknowledgements, and permission handling.
8. Audit responsive behavior and critical workflows on supported devices, distinguishing code inspection from actual device testing.
9. Inspect automated tests, CI workflows, Render deployment/health/recovery configuration, backup/restore readiness, and free-tier compliance.
10. Identify regressions, duplicate/stubbed workflows, security risks, blockers, and dependencies.

## Evidence and reporting standard
For every finding provide:
- Severity: Critical / High / Medium / Low / Info
- Status: Verified / Partially Verified / Not Working / Not Tested / Unknown
- Exact file path and line/function/route where possible
- Evidence and reproducible steps, if actually tested
- User/business impact
- Recommended next action (recommendation only; do not implement)

Clearly separate:
- Confirmed facts from source inspection
- Runtime/device tests actually executed
- Inferences and unverified assumptions

## Required deliverable
Prepare `BNR_AUDIT_REPORT.md` on THIS audit branch only. Do not modify this order file. The report must include:
- Audit date and exact audited `master` SHA
- Executive summary
- Architecture and module inventory
- Findings grouped by severity
- Workflow/device verification matrix
- Data/persistence and security assessment
- CI/CD, backup/recovery, and ₹0-cost assessment
- Prioritized remediation backlog with dependencies
- Test evidence and explicit untested areas
- A defensible completion score out of 100, with scoring formula and evidence; do not reuse historical 50% without re-measuring

## Final instruction
This is an audit-only task. Stop after committing the report file to this same audit branch, and provide the report path, commit SHA, audited master SHA, and any limitations. Do not merge or deploy. ChatGPT will independently review the report against the repository before any implementation is approved.
