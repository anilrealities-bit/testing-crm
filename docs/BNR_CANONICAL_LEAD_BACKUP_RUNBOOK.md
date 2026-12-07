# BNR Canonical Lead Migration — Backup and Export Runbook

Status: PREPARATION ONLY. Do not apply the canonical lead migration or change the CRM UI until the gates below are satisfied.

Project: `rpvyiqsogdzhczplzekt` (Supabase, ap-south-1)
Repository: `anilrealities-bit/testing-crm`, branch `master`
Budget: ₹0. This procedure must not enable paid PITR, upgrade the plan, create a paid branch, or incur any charge.

## 1. Safety rules

- Do not run `supabase db push`, `supabase migration up`, `apply_migration`, `db reset --linked`, or the staged canonical migration as part of backup preparation.
- Do not paste the database password, connection string, service-role key, or any export containing personal data into ChatGPT, GitHub, issue trackers, or chat.
- Do not delete browser storage, clear site data, uninstall the PWA, sign out of the only device holding legacy lead data, or overwrite an existing export.
- Keep backup files outside the Git repository and store a second encrypted copy off-device.
- A backup is not considered verified until file checksums, non-zero expected table exports, and a restore rehearsal against a disposable local database have succeeded.

## 2. What this backup does and does not cover

The Supabase CLI `supabase db dump` command uses Supabase-specific filtering and excludes managed schemas such as `auth` and `storage` (and extension-managed schemas). Therefore, the three SQL files below are a logical backup of the project's supported custom database objects/data and roles; do not describe them as a complete platform backup. Storage objects, Auth/provider configuration, Edge Function code/secrets, DNS, and application/browser Local Storage need separate preservation.

For this lead migration, the custom database backup must include all `public` tables, especially:
- `lead_assignments`
- `lead_assignment_history`
- `bnr_lead_actions`
- `bnr_deleted_record_tombstones`
- all other public CRM tables, not only the four lead-related tables

Supabase Free does not provide the automatic daily database backups available on paid plans. Do not enable paid PITR under the ₹0 rule.

## 3. Create the custom database backup on a trusted laptop

Prerequisites: Supabase CLI, Docker Desktop, and access to the Supabase project's Database > Connect connection string. Use the Session pooler connection string unless your network supports the direct connection.

Create a private directory outside the repository. Example (macOS/Linux):

```bash
umask 077
mkdir -p "$HOME/BNR-CRM-Backups/$(date -u +%Y%m%dT%H%M%SZ)"
export BNR_BACKUP_DIR="$(find "$HOME/BNR-CRM-Backups" -mindepth 1 -maxdepth 1 -type d | sort | tail -n 1)"
```

Set `SUPABASE_DB_URL` in the local terminal session only. Do not put the literal password in a shell command saved to history, source control, or a shared document. Then run:

```bash
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL in this terminal session first}"
supabase --version
docker info >/dev/null
supabase db dump --db-url "$SUPABASE_DB_URL" -f "$BNR_BACKUP_DIR/roles.sql" --role-only
supabase db dump --db-url "$SUPABASE_DB_URL" -f "$BNR_BACKUP_DIR/schema.sql"
supabase db dump --db-url "$SUPABASE_DB_URL" -f "$BNR_BACKUP_DIR/data.sql" --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
sha256sum "$BNR_BACKUP_DIR"/*.sql > "$BNR_BACKUP_DIR/SHA256SUMS.txt"
ls -lh "$BNR_BACKUP_DIR"
```

If a command fails, stop. Do not treat partial files as a backup. Keep the exact CLI output privately and resolve the error before retrying.

Important: the CLI command excludes Supabase-managed schemas. Preserve Auth settings, Storage objects, Edge Functions and their configuration separately using the appropriate supported export/backup process. Never copy secrets into the repository.

## 4. Verify the custom database backup

- Confirm all three SQL files exist and are non-empty.
- Run `sha256sum -c "$BNR_BACKUP_DIR/SHA256SUMS.txt"`.
- Rehearse restore into a disposable local Postgres/Supabase environment only; never restore over the connected project.
- Compare table inventory and row counts between source and restored copy.
- Keep the backup immutable after verification; create a new timestamped directory for each new backup.
- Record the UTC timestamp, CLI version, project reference, file sizes, checksums, restore result, and operator in a private backup manifest. Do not put credentials or personal lead data in the manifest.

## 5. Legacy browser lead export — separate from Supabase

The CRM's current lead creation path still uses browser Local Storage. A Supabase database dump cannot capture those device-local lead records.

The export must be taken from every active browser profile/device that may contain unique CRM leads, especially the iPhone Safari/PWA profile used for day-to-day entry. Do not clear browser data, reinstall the PWA, or sign out before export.

Required export contents:
- Complete original lead objects, including stable original IDs and unknown/legacy fields.
- Preserve original array/object structure and timestamps.
- Keep assignment references, action/activity references, and deletion/tombstone records as separate datasets.
- Include a source-device/profile label and export timestamp in a manifest, not in the lead records.
- Do not deduplicate by name or phone; do not normalize or rewrite IDs.
- Store each raw export as immutable JSON outside the repository and compute SHA-256 checksums.

Do not use a partial screenshot, manually copied contact list, or a property inventory export as a substitute for the lead JSON export. If the CRM screen does not provide a full raw JSON export, stop and implement a controlled admin-only export feature as a separate, reviewed change before attempting migration. Do not improvise with browser console snippets on the only live data-holding device.

## 6. Reconciliation gate

The latest read-only audit found:
- 11 distinct currently assigned lead IDs, each with assignment history.
- 40 lead-action rows referencing those 11 IDs.
- 3 lead tombstones.
- 2 tombstoned IDs have no linked assignment/history/action rows.
- 1 tombstoned ID has 1 assignment row, 2 history rows, and 3 action rows.

The tombstone with linked history must remain deleted while its history is retained. The two tombstones without linked history must also remain tombstones unless the raw legacy export provides reviewed evidence otherwise. Never restore a deleted lead simply because linked rows exist.

After exports are available, generate a metadata-only dry-run report:
1. Compare source lead IDs across every device export without merging records.
2. Compare IDs with current assignment rows, assignment history, actions, and tombstones.
3. Flag duplicate IDs with different payload hashes, missing references, conflicting current assignments, and tombstone overlaps.
4. Confirm all original lead fields are retained in the future JSONB `data` column.
5. Produce counts and opaque IDs/hashes only in the report; do not print names, phone numbers, or emails.
6. Obtain explicit review of every conflict before any insert or update.

## 7. Go / no-go gates

Migration remains NO-GO until all are true:
- [ ] Custom database backup created, checksummed, and restore-rehearsed.
- [ ] Separate Auth/Storage/application configuration preservation plan completed.
- [ ] Raw legacy lead exports obtained from every relevant device/profile.
- [ ] All lead IDs and linked records reconciled with zero unexplained conflicts.
- [ ] Tombstone/history handling explicitly reviewed.
- [ ] Dry-run row counts and rollback plan approved.
- [ ] User explicitly approves applying the additive migration.

Even after the migration is approved and applied, the CRM UI must remain on its existing Local Storage path until API write/read parity, authorization, rollback, and cross-device tests pass. Migration approval is not automatic UI-cutover approval.

## 8. Current state

At the time this runbook was prepared:
- `public.bnr_leads` was absent.
- The staged migration `supabase/migrations/202612070001_bnr_canonical_lead_records.sql` was not applied.
- No live database schema or records were changed by this preparation.
- A complete verified backup and raw legacy browser lead export had not yet been established.
