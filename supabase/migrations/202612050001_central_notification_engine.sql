-- Central Notification & Escalation Engine
-- Staged on notifications-central-system only. Apply to the CRM database only after
-- explicit production-database approval; this file is not auto-executed.

create table if not exists public.bnr_notifications (
  id text primary key,
  event_key text not null,
  recipient_id text not null,
  recipient_role text not null,
  title text not null,
  body text not null default '',
  category text not null,
  severity text not null default 'INFO'
    check (severity in ('INFO','REMINDER','IMPORTANT','CRITICAL')),
  status text not null default 'GENERATED'
    check (status in ('SCHEDULED','GENERATED','DELIVERED','READ','ACKNOWLEDGED','ACTION_COMPLETED','ESCALATED','CLOSED')),
  action_required boolean not null default false,
  action_confirmed_at timestamptz,
  due_at timestamptz,
  next_escalation_at timestamptz,
  escalation_level integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_key, recipient_id)
);

create index if not exists bnr_notifications_recipient_created_idx
  on public.bnr_notifications (recipient_id, created_at desc);
create index if not exists bnr_notifications_pending_escalation_idx
  on public.bnr_notifications (next_escalation_at)
  where action_required = true and action_confirmed_at is null and status <> 'CLOSED';

create table if not exists public.bnr_notification_rules (
  id text primary key,
  event_type text not null unique,
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists public.bnr_push_subscriptions (
  id text primary key,
  employee_id text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  device_label text not null default 'Unknown device',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, endpoint)
);

alter table public.bnr_notifications enable row level security;
alter table public.bnr_notification_rules enable row level security;
alter table public.bnr_push_subscriptions enable row level security;

-- All access is server-mediated with the existing service-role credential.
-- No client-facing anon/authenticated policies are created.
