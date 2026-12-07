-- BNR CRM security hardening
-- Scope: remove direct PostgREST table privileges from client-facing roles.
-- This migration does not alter rows, table definitions, RLS settings, or service_role grants.
-- Apply only after a verified restorable database backup.

begin;

revoke all privileges on table
  public.bnr_crm_access_audit,
  public.bnr_crm_control,
  public.bnr_lead_actions,
  public.bnr_notification_rules,
  public.bnr_notifications,
  public.bnr_push_subscriptions,
  public.lead_assignment_history,
  public.lead_assignments
from public, anon, authenticated;

-- Fail the migration if a client role still has any direct table privilege.
do $$
declare
  target_table text;
  privilege_name text;
begin
  foreach target_table in array array[
    'bnr_crm_access_audit',
    'bnr_crm_control',
    'bnr_lead_actions',
    'bnr_notification_rules',
    'bnr_notifications',
    'bnr_push_subscriptions',
    'lead_assignment_history',
    'lead_assignments'
  ]
  loop
    foreach privilege_name in array array[
      'SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'
    ]
    loop
      if has_table_privilege('anon', format('public.%I', target_table), privilege_name)
         or has_table_privilege('authenticated', format('public.%I', target_table), privilege_name)
      then
        raise exception 'Client role still has % privilege on public.%', privilege_name, target_table;
      end if;
    end loop;

    -- Preserve the server-side service role's existing CRUD access.
    if not (
      has_table_privilege('service_role', format('public.%I', target_table), 'SELECT')
      and has_table_privilege('service_role', format('public.%I', target_table), 'INSERT')
      and has_table_privilege('service_role', format('public.%I', target_table), 'UPDATE')
      and has_table_privilege('service_role', format('public.%I', target_table), 'DELETE')
    ) then
      raise exception 'service_role CRUD access is not intact on public.%', target_table;
    end if;
  end loop;
end
$$;

commit;
