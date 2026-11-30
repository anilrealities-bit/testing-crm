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
