# BNR Notifications Central System — Permanent Preservation & Universal User Policy

**Status:** Permanent MASTER baseline policy  
**Effective date:** 2026-12-06  
**Canonical branch:** `master`

## Non-negotiable preservation rule

The Notifications Central System is a core CRM capability. Its verified behavior and notification lifecycle must be preserved across future CRM changes. No feature, refactor, UI redesign, authentication change, employee-management change, or deployment cleanup may silently remove, bypass, weaken, or replace this system.

Any intentional change to notification behavior requires explicit owner approval, impact review, regression testing, and an updated verification record.

## Universal user coverage

The same central notification architecture and business rules apply to:

- Existing Admin, Manager, and Associate accounts
- Newly created accounts
- All future employee accounts, regardless of role
- Each supported device/browser on which a user signs in

Notifications remain recipient-specific: the authenticated employee identity is taken from the server session, and push subscriptions are stored against that employee ID. A user's notification must not be delivered to another employee merely because they share a device or role.

## Device registration and consent

Push permission and subscription are device/browser-specific, not automatically inherited from an employee account. Each user must enable notifications on each device/browser they want to receive push notifications on. The CRM must use the browser/OS permission flow and must never bypass or silently grant notification permission.

Once permission is granted and the device subscription is registered to the authenticated employee, the existing central delivery flow must work for that user, including while the CRM is backgrounded, closed, or the user is logged out, subject to OS/browser permission and subscription validity.

If a user signs in on a different device, that device must be registered separately. If a device subscription expires or is revoked, the CRM must allow the user to re-enable it without affecting other devices or users.

## Preservation requirements for every future update

1. Keep central notification persistence and recipient-specific inbox behavior.
2. Keep server-authoritative recipient identity; never trust a client-supplied employee ID for subscription ownership.
3. Keep per-user, per-device push subscription registration and delivery.
4. Keep existing event routing, site-visit reminders, lead-action follow-ups, escalation/confirmation behavior, and Admin/Manager fallback rules as approved in the product workflow.
5. Keep service-worker push handling and notification-click behavior.
6. Keep logout independent from push-subscription deletion; logout must not silently unregister the device.
7. Preserve the VAPID key pairing and deployment configuration. Never commit private keys or subscription secrets.
8. Run the five-scenario real-device smoke test after material changes to authentication, service worker, push subscription, delivery, or notification lifecycle code.
9. Update the verification record with test date, device/iOS version, scenario outcomes, and available diagnostics.

## Required onboarding behavior

The CRM must make notification setup available to every authenticated user, including accounts that existed before this policy and accounts created later. A user should be clearly guided to enable notifications on each device. Because browser/OS permission requires user consent and a user gesture, the CRM must not claim that push is enabled until permission is granted and the subscription has been successfully saved for that authenticated employee.

Existing users who have not registered a device remain eligible to enable it. New accounts must receive the same onboarding guidance on first sign-in. This policy applies equally to Admin, Manager, and Associate accounts.

## Verified baseline

The five real-iPhone scenarios were user-confirmed as passed and recorded in:

`docs/verification/notifications-central-system-master-verification-2026-12-06.md`

This policy document records preservation and universal-coverage requirements. It does not itself prove that every current employee has registered every device; device registration must be verified per user/device.
