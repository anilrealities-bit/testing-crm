create or replace function public.bnr_auth_issue_password_reset(p_user_id text, p_otp_hash text, p_expires_at text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.employees where id = p_user_id and coalesce(status,'ACTIVE') = 'ACTIVE') then return false; end if;
  insert into public.password_reset_requests(request_id, user_id, status, requested_at, reviewed_at, request_data)
  values ('OTP:' || p_user_id, p_user_id, 'PENDING', now()::text, null,
    jsonb_build_object('otpHash', p_otp_hash, 'expiresAt', p_expires_at, 'attempts', 0))
  on conflict (request_id) do update set status = 'PENDING', requested_at = excluded.requested_at,
    reviewed_at = null, request_data = excluded.request_data;
  return true;
end;
$$;

create or replace function public.bnr_auth_complete_password_reset(p_user_id text, p_otp_hash text, p_password_hash text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_request public.password_reset_requests%rowtype; v_attempts integer; v_expires bigint;
begin
  select * into v_request from public.password_reset_requests
   where request_id = 'OTP:' || p_user_id and user_id = p_user_id and status = 'PENDING' for update;
  if not found then return 'NO_OTP'; end if;
  v_attempts := coalesce((v_request.request_data->>'attempts')::integer, 0);
  if v_attempts >= 5 then update public.password_reset_requests set status = 'LOCKED' where request_id = v_request.request_id; return 'TOO_MANY_ATTEMPTS'; end if;
  v_expires := nullif(v_request.request_data->>'expiresAt','')::bigint;
  if v_expires is null or (extract(epoch from now()) * 1000)::bigint > v_expires then
    update public.password_reset_requests set status = 'EXPIRED' where request_id = v_request.request_id; return 'EXPIRED';
  end if;
  if v_request.request_data->>'otpHash' is distinct from p_otp_hash then
    v_attempts := v_attempts + 1;
    update public.password_reset_requests set request_data = jsonb_set(request_data, '{attempts}', to_jsonb(v_attempts), true) where request_id = v_request.request_id;
    if v_attempts >= 5 then update public.password_reset_requests set status = 'LOCKED' where request_id = v_request.request_id; return 'TOO_MANY_ATTEMPTS'; end if;
    return 'INCORRECT';
  end if;
  if not exists (select 1 from public.employees where id = p_user_id and coalesce(status,'ACTIVE') = 'ACTIVE') then return 'ACCOUNT_INACTIVE'; end if;
  insert into private.employee_credentials(employee_id, password_hash, temporary_password_hash, must_change_password, temp_password_expires_at, updated_at)
  values (p_user_id, p_password_hash, null, false, null, now())
  on conflict (employee_id) do update set password_hash = excluded.password_hash,
    temporary_password_hash = null, must_change_password = false,
    temp_password_expires_at = null, updated_at = now();
  update public.password_reset_requests set status = 'COMPLETED', reviewed_at = now()::text,
    request_data = request_data - 'otpHash' where request_id = v_request.request_id;
  return 'SUCCESS';
end;
$$;

create or replace function public.bnr_auth_cancel_password_reset(p_user_id text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.password_reset_requests set status = 'CANCELLED', reviewed_at = now()::text,
    request_data = request_data - 'otpHash'
  where request_id = 'OTP:' || p_user_id and user_id = p_user_id and status = 'PENDING';
  return found;
end;
$$;

revoke all on function public.bnr_auth_issue_password_reset(text, text, text) from public, anon, authenticated;
revoke all on function public.bnr_auth_complete_password_reset(text, text, text) from public, anon, authenticated;
revoke all on function public.bnr_auth_cancel_password_reset(text) from public, anon, authenticated;
grant execute on function public.bnr_auth_issue_password_reset(text, text, text) to service_role;
grant execute on function public.bnr_auth_complete_password_reset(text, text, text) to service_role;
grant execute on function public.bnr_auth_cancel_password_reset(text) to service_role;
