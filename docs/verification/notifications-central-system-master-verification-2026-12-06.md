# BNR Notifications Central System — MASTER Verification Record

- **Verification date:** 2026-12-06
- **Branch:** `master`
- **Result:** **PASS — 5/5 user-reported device scenarios**
- **System:** BNR Notifications Central System / Web Push
- **Test device:** iPhone (exact model and iOS version not recorded)
- **Tester/evidence source:** User-confirmed real-device results in the project conversation. No screenshots, device logs, or provider delivery receipts are attached to this record.

## Scenario results

| # | Scenario | Result | Evidence |
|---|---|---|---|
| 1 | iPhone locked / Lock Screen | PASS | User confirmed that a real notification arrived on the phone. |
| 2 | CRM open, then sent to background / Home Screen | PASS | User confirmed the notification arrived. |
| 3 | CRM swiped away from the iOS app switcher | PASS | User confirmed the notification arrived. |
| 4 | CRM user logged out | PASS | User confirmed the notification arrived. |
| 5 | CRM closed and iPhone locked | PASS | User confirmed the notification arrived. |

## Verification summary

All five scenarios above were explicitly reported by the user as passed on the actual iPhone. This records the observed test outcome; it is not a claim of exhaustive testing across all iPhone models, iOS versions, devices, network conditions, or notification-permission states.

## Operating notes

- Push delivery depends on the user having granted notification permission and having a valid registered push subscription.
- Removing the installed web app or revoking notification permission may prevent delivery and should be treated as a separate re-enrolment/permission scenario.
- Repeat this five-scenario smoke test after material changes to service-worker registration, push-subscription handling, VAPID configuration, notification delivery, or logout/session handling.
- For future test runs, record the device model, iOS version, test timestamp, notification event/recipient, and any available delivery diagnostics. Do not include push endpoint URLs, VAPID private keys, or other secrets in this record.

## Baseline status

This document is a verification record only. It does not change application code, notification rules, user data, or runtime configuration.
