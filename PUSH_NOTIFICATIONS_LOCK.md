# BNR Push Notifications — Protected Baseline Record

Status: PRESERVATION BASELINE — DO NOT MODIFY WITHOUT EXPLICIT OWNER APPROVAL
Recorded: 2026-12-05
Repository: anilrealities-bit/testing-crm
Source branch at lock time: notifications-central-system
Verified live deployment commit: 7291458d95d5bccf64c5054d704cf49285b16d74
Prior push-delivery implementation commit: e7f83b3ee2528c6e2da1f50b57cabf660bb3bf76
Staging service: bnr-notifications-central-staging
Staging URL: https://bnr-notifications-central-staging.onrender.com

## Preserved behaviour
- Authenticated user can register a browser/PWA push subscription.
- Subscription is stored against the authenticated employee ID.
- Existing subscriptions are upserted using the employee_id + endpoint conflict target.
- Immediate central notifications are sent to registered recipient devices.
- Service worker displays received push notifications and handles notification clicks.
- iPhone Home Screen PWA registration and lock-screen delivery were successfully demonstrated by the owner on 2026-12-05.

## Protected scope
Preserve the complete working push-notification path, including at minimum:
- web/index.html — user registration and enable-notifications flow
- web/server.js — authenticated push-key and subscription endpoints
- web/notification_engine.js — subscription persistence and recipient delivery
- web/push_delivery.js — VAPID/Web Push transport
- web/sw.js — service-worker push display and click handling
- related VAPID environment-variable names and required runtime dependencies/configuration

## Change-control rule
No refactor, replacement, removal, schema change, endpoint change, permission change, VAPID rotation, service-worker change, or UI-flow change may be made to this feature without explicit owner approval. Any approved change must first preserve a rollback point and then pass registration, database persistence, immediate delivery, minimized-app delivery, iPhone lock-screen delivery, and notification-click tests.

Do not merge this feature into MASTER or deploy it to production without separate explicit approval.

## Snapshot
This branch was created from the exact live commit listed above. Keep this branch as a rollback/preservation checkpoint. The source branch may continue receiving unrelated work, but changes to the protected scope must be treated as blocked until explicitly approved.
