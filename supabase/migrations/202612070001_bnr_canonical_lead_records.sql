-- BNR canonical lead-record foundation (staged on MASTER only).
-- This migration is intentionally NOT applied to the connected Supabase database.
-- It creates an empty authoritative store; data reconciliation is a separate,
-- reviewed phase with dry-run counts and an explicit rollback plan.
--
-- Compatibility:
--   * Preserve every existing lead ID as text (including lead_01 and lead_<timestamp>).
--   * Keep legacy agent ownership separate from lead_assignments, which remains
--     authoritative whenever an explicit assignment row exists.
--   * Retain the complete original lead object in data JSONB so unknown/legacy
--     fields are not discarded during the eventual migration.
--   * Do not add employee/property foreign keys: historical lead references may
--     outlive or differ from the currently provisioned employee/property rows.

create table if not exists public.bnr_leads (
  id text primary key,
  client_name text not null default '',
  phone text not null default '',
  email text,
  requirement text not null default '',
  budget text not null default '',
  location text not null default '',
  lead_source text not null default '',
  status text not null default 'NEW',
  legacy_agent_id text,
  legacy_agent_name text,
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object'),
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1 check (version > 0)
);

create index if not exists bnr_leads_status_updated_idx
  on public.bnr_leads (status, updated_at desc);

create index if not exists bnr_leads_legacy_agent_updated_idx
  on public.bnr_leads (legacy_agent_id, updated_at desc);

create index if not exists bnr_leads_created_idx
  on public.bnr_leads (created_at desc);

create index if not exists bnr_leads_phone_idx
  on public.bnr_leads (phone);

create index if not exists bnr_leads_client_name_idx
  on public.bnr_leads (lower(client_name));

alter table public.bnr_leads enable row level security;

-- CRM server routes use the existing server-side Supabase service-role key.
-- Do not expose this table to browser anon/authenticated clients directly.
revoke all on table public.bnr_leads from public, anon, authenticated;
grant select, insert, update, delete on table public.bnr_leads to service_role;
