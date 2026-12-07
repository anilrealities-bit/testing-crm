# Android Room Migration Safety

## Current verified baseline

- Room database class: `CrmDatabase`.
- Database name: `bombay_nest_crm.db`.
- Current Room version: `2`.
- Existing entities/tables: `users`, `properties`, `leads`, `agent_activities`, `attendance`, and `whatsapp_inbox`.
- The earliest available repository snapshot already used Room version 2. This does not establish which schema versions may exist on previously installed staff devices.
- Existing local records are still written through Room DAOs and must be preserved.

## Changes in this milestone

- Room schema export is enabled (`exportSchema = true`).
- KSP is configured to write Room schema JSON into `app/schemas`.
- Android CI verifies that `app/schemas/2.json` is generated and uploads it as the `bnr-room-schema-v2` artifact for 30 days.

## Explicit safety holds

- Do not increment the Room database version until the exported version-2 schema is reviewed and checked into source control.
- Do not remove `fallbackToDestructiveMigration()` until every supported installed schema version is identified and a migration path is implemented and tested for each supported upgrade.
- Do not add a destructive migration, database reset, data import, or automatic table rewrite.
- Do not map legacy numeric Room property/lead IDs directly to web string IDs. Shared records need separate stable remote identifiers.
- Do not enable production sync writes or claim cross-device sync until server ownership, idempotency, acknowledgements, retry behavior, and conflict handling are implemented and tested.

## Next gated steps

1. Retrieve and review the CI-generated version-2 schema artifact, then commit the exact generated snapshot under `app/schemas/2.json`.
2. Identify supported historical Room versions from actual release/install evidence. The current source history alone is insufficient to rule out version 1 installations.
3. Add migration tests that open a database created with each supported prior schema, upgrade it, and verify all six tables and representative records remain intact.
4. Only after those tests pass, decide whether the destructive fallback can be safely replaced by explicit migrations.
5. Design a separate shared-data cache using stable string remote IDs and a durable outbox. Keep existing local tables intact during the transition.

## Acceptance status

- [x] Schema export enabled.
- [x] CI configured to verify and retain the generated v2 schema.
- [ ] Generated v2 schema reviewed and committed.
- [ ] Historical installed schema versions established.
- [ ] Upgrade migration tests for every supported version.
- [ ] Non-destructive migration path implemented and verified.
- [ ] Shared-data outbox and synchronization acceptance tests.

This milestone is a schema-observability improvement only. It does not alter the Room version, local data, existing DAO behavior, login, or live sync behavior.
