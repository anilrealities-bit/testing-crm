create or replace function public.bnr_auth_lookup(p_identifier text)
returns jsonb language sql security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id, 'name', e.name, 'role', e.role, 'email', e.email, 'phone', e.phone,
    'status', coalesce(e.status, 'ACTIVE'), 'avatar', coalesce(e.profile_data->>'avatar', ''),
    'createdAt', e.profile_data->>'createdAt', 'createdBy', e.profile_data->>'createdBy',
    'passwordHash', c.password_hash, 'temporaryPasswordHash', c.temporary_password_hash,
    'mustChangePassword', coalesce(c.must_change_password, false),
    'tempPasswordExpiresAt', c.temp_password_expires_at
  )
  from public.employees e
  left join private.employee_credentials c on c.employee_id = e.id
  where lower(e.id) = lower(trim(coalesce(p_identifier, '')))
     or lower(coalesce(e.email, '')) = lower(trim(coalesce(p_identifier, '')))
     or (
       length(regexp_replace(coalesce(p_identifier, ''), '[^0-9]', '', 'g')) >= 8
       and length(regexp_replace(coalesce(e.phone, ''), '[^0-9]', '', 'g')) >= 8
       and right(regexp_replace(e.phone, '[^0-9]', '', 'g'), 10)
           = right(regexp_replace(p_identifier, '[^0-9]', '', 'g'), 10)
     )
  order by case when lower(e.id) = lower(trim(coalesce(p_identifier, ''))) then 0
                when lower(coalesce(e.email, '')) = lower(trim(coalesce(p_identifier, ''))) then 1 else 2 end
  limit 1;
$$;

create or replace function public.bnr_auth_list_employees()
returns jsonb language sql security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'name', e.name, 'role', e.role, 'email', e.email, 'phone', e.phone,
    'status', coalesce(e.status, 'ACTIVE'), 'avatar', coalesce(e.profile_data->>'avatar', ''),
    'mustChangePassword', coalesce(c.must_change_password, false),
    'createdAt', e.profile_data->>'createdAt'
  ) order by e.id), '[]'::jsonb)
  from public.employees e
  left join private.employee_credentials c on c.employee_id = e.id;
$$;

create or replace function public.bnr_auth_create_employee(p_employee jsonb, p_credential jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_id text := trim(coalesce(p_employee->>'id', ''));
begin
  if v_id = '' or trim(coalesce(p_employee->>'name', '')) = '' then raise exception 'Employee ID and name are required'; end if;
  if exists (select 1 from public.employees where id = v_id) then raise exception 'Employee ID already exists'; end if;
  if exists (select 1 from public.employees where lower(coalesce(email,'')) = lower(coalesce(p_employee->>'email','')) and coalesce(p_employee->>'email','') <> '') then raise exception 'Employee email already exists'; end if;
  if exists (select 1 from public.employees where right(regexp_replace(coalesce(phone,''), '[^0-9]', '', 'g'),10) = right(regexp_replace(coalesce(p_employee->>'phone',''), '[^0-9]', '', 'g'),10) and length(regexp_replace(coalesce(p_employee->>'phone',''), '[^0-9]', '', 'g')) >= 10) then raise exception 'Employee mobile already exists'; end if;

  insert into public.employees(id, name, role, email, phone, status, profile_data)
  values (v_id, trim(p_employee->>'name'), trim(p_employee->>'role'),
    nullif(lower(trim(p_employee->>'email')), ''), nullif(trim(p_employee->>'phone'), ''),
    coalesce(nullif(p_employee->>'status',''), 'ACTIVE'),
    jsonb_build_object('avatar', coalesce(p_employee->>'avatar',''),
      'createdAt', coalesce(p_employee->>'createdAt', now()::text),
      'createdBy', coalesce(p_employee->>'createdBy','BNR-ADM-001')));

  insert into private.employee_credentials(employee_id, password_hash, temporary_password_hash, must_change_password, temp_password_expires_at, updated_at)
  values (v_id, nullif(p_credential->>'passwordHash',''), nullif(p_credential->>'temporaryPasswordHash',''),
    coalesce((p_credential->>'mustChangePassword')::boolean, true), p_credential->>'tempPasswordExpiresAt', now());
  return jsonb_build_object('success', true, 'id', v_id);
end;
$$;

create or replace function public.bnr_auth_update_credentials(p_employee_id text, p_password_hash text, p_temporary_password_hash text, p_must_change_password boolean, p_temp_password_expires_at text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update private.employee_credentials set password_hash = p_password_hash,
    temporary_password_hash = p_temporary_password_hash,
    must_change_password = coalesce(p_must_change_password, false),
    temp_password_expires_at = p_temp_password_expires_at, updated_at = now()
  where employee_id = p_employee_id;
  if not found then raise exception 'Credential record not found for employee'; end if;
  return true;
end;
$$;

create or replace function public.bnr_auth_rollback_employee(p_employee_id text, p_email text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.employees where id = p_employee_id
    and lower(coalesce(email,'')) = lower(trim(coalesce(p_email,'')))
    and profile_data->>'createdBy' = 'BNR-ADM-001') then return false; end if;
  delete from private.employee_credentials where employee_id = p_employee_id;
  delete from public.employees where id = p_employee_id;
  return true;
end;
$$;

revoke all on function public.bnr_auth_lookup(text) from public, anon, authenticated;
revoke all on function public.bnr_auth_list_employees() from public, anon, authenticated;
revoke all on function public.bnr_auth_create_employee(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.bnr_auth_update_credentials(text, text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.bnr_auth_rollback_employee(text, text) from public, anon, authenticated;
grant execute on function public.bnr_auth_lookup(text) to service_role;
grant execute on function public.bnr_auth_list_employees() to service_role;
grant execute on function public.bnr_auth_create_employee(jsonb, jsonb) to service_role;
grant execute on function public.bnr_auth_update_credentials(text, text, text, boolean, text) to service_role;
grant execute on function public.bnr_auth_rollback_employee(text, text) to service_role;
