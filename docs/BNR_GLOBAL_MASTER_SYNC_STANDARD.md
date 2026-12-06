# BNR Global Master Sync & Cross-Device Standard

**Status:** Permanent project standard  
**Applies:** During CRM development, final completion, and all future maintenance  
**Authority:** MASTER branch is the single source of truth

## Non-negotiable rule

Every approved change merged or committed to `master` must be implemented consistently across the BNR CRM experience on iPhone, Android phones, iPad/tablets, laptops, desktops, and other supported screen sizes. This requirement remains in force permanently, including after the CRM is declared complete.

The goal is one CRM, one feature set, one permission model, one authoritative data/backend system, and one consistent experience across devices—not separate mobile and desktop products.

## Required implementation standards

1. **Single source of truth:** MASTER is authoritative. Do not create divergent device-specific feature versions or silently maintain separate implementations.
2. **Feature parity:** Every role-authorized CRM capability available on one supported device must be available and functional on the others, unless a documented platform limitation makes an equivalent interaction necessary.
3. **Responsive presentation:** Layout, navigation, cards, tables, dialogs, forms, controls, and typography must adapt to the viewport and input method without hiding functionality or causing clipping, overlap, inaccessible controls, or unintended page scrolling.
4. **Consistent business logic:** Validation, workflows, calculations, permissions, notifications, and state transitions must behave consistently across devices.
5. **Shared backend and data:** Devices must use the same authoritative backend and data model. Changes made on one device must become visible on other devices through the supported synchronization model.
6. **PWA/cache/version handling:** Where applicable, releases must handle service-worker caches and client version updates safely. Stale clients must not silently overwrite newer data; offline changes must reconcile according to an explicit, safe sync strategy.
7. **Backward compatibility and migrations:** Backend/API/schema changes must consider supported older clients, safe migrations, and rollback. Do not ship a change that strands a supported device or corrupts existing records.
8. **Preservation:** Existing approved BNR Hero navy-and-gold design, authentication, roles, permissions, data, media/intro experience, email workflows, and working functionality must be preserved unless a change is explicitly requested and approved.
9. **Cost constraint:** Keep the project within the established ₹0/permanent-free constraint. Do not introduce paid services, billing, or paid AI usage without a separate explicit approval.
10. **MASTER-only discipline:** Implement approved production changes on MASTER. Do not introduce another active production branch or alter unrelated modules as part of a narrow change.

## Mandatory release and verification gate

A change is not considered globally complete merely because it works on the developer's device or because deployment succeeded.

For every change, record:

- The MASTER commit and the deployed release/version.
- The affected modules, roles, APIs, data structures, and client assets.
- The device/browser/viewport combinations tested, including relevant iPhone Safari, Android browser, tablet, and laptop/desktop coverage.
- Functional checks for the changed workflow, including role/permission behavior and data persistence/synchronization where relevant.
- Responsive checks for dialogs, forms, navigation, scrolling, orientation, and touch/mouse/keyboard interaction where relevant.
- Regression checks for unaffected critical workflows and existing data.
- Any unsupported device/browser, blocked test, or known limitation.

Use a status of **PASS**, **FAIL**, or **NOT TESTED** for each relevant check. Never report NOT TESTED as PASS. If a supported device fails, keep the change open, fix it, or explicitly document the blocker; do not declare global completion.

## Deployment and update consistency

- A MASTER commit is not proof that all devices have received the update.
- Confirm the production deployment is live and tied to the intended MASTER commit.
- Confirm clients can obtain the current version through the normal update/refresh flow.
- Verify that the same feature and data behavior is available across supported devices after update.
- Communicate any required user refresh/relogin and any temporary compatibility window.
- Do not claim immediate cross-device visibility where the underlying sync or offline model does not provide it.

## Permanent acceptance principle

**One MASTER. One CRM. One consistent feature set. Every supported device. Every approved update. Always.**

This standard survives CRM completion and applies to every future feature, bug fix, security patch, UI change, backend change, dependency update, and maintenance release.
