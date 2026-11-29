'use strict';

// Server-only durable employee and credential adapter for BNR.
// Uses narrowly-scoped SECURITY DEFINER RPCs; the service key must never reach the browser.
function getConfig() {
  const baseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return baseUrl && serviceKey ? { baseUrl, serviceKey } : null;
}

async function rpc(name, args) {
  const config = getConfig();
  if (!config) throw new Error('Supabase employee authentication is not configured.');
  const response = await fetch(config.baseUrl + '/rest/v1/rpc/' + encodeURIComponent(name), {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: 'Bearer ' + config.serviceKey,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(args || {})
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error('Supabase employee store request failed (' + response.status + '): ' + body.slice(0, 240));
  }
  return body ? JSON.parse(body) : null;
}

async function findAccount(identifier) {
  const row = await rpc('bnr_auth_lookup', { p_identifier: String(identifier || '').trim() });
  return row && typeof row === 'object' && !Array.isArray(row) ? {
    id: String(row.id || ''),
    name: String(row.name || ''),
    role: String(row.role || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    status: String(row.status || 'ACTIVE'),
    avatar: String(row.avatar || ''),
    createdAt: row.createdAt || null,
    createdBy: row.createdBy || null,
    passwordHash: row.passwordHash || null,
    temporaryPasswordHash: row.temporaryPasswordHash || null,
    mustChangePassword: Boolean(row.mustChangePassword),
    tempPasswordExpiresAt: row.tempPasswordExpiresAt || null
  } : null;
}

async function listEmployees() {
  const rows = await rpc('bnr_auth_list_employees', {});
  return Array.isArray(rows) ? rows : [];
}

async function createEmployee(employee, credential) {
  return rpc('bnr_auth_create_employee', {
    p_employee: employee,
    p_credential: credential
  });
}

async function updateCredentials(employeeId, values) {
  return rpc('bnr_auth_update_credentials', {
    p_employee_id: String(employeeId),
    p_password_hash: values.passwordHash || null,
    p_temporary_password_hash: values.temporaryPasswordHash || null,
    p_must_change_password: Boolean(values.mustChangePassword),
    p_temp_password_expires_at: values.tempPasswordExpiresAt || null
  });
}

async function issuePasswordReset(userId, otpHash, expiresAt) {
  return rpc('bnr_auth_issue_password_reset', {
    p_user_id: String(userId),
    p_otp_hash: String(otpHash),
    p_expires_at: String(expiresAt)
  });
}

async function completePasswordReset(userId, otpHash, passwordHash) {
  return rpc('bnr_auth_complete_password_reset', {
    p_user_id: String(userId),
    p_otp_hash: String(otpHash),
    p_password_hash: String(passwordHash)
  });
}

async function cancelPasswordReset(userId) {
  return rpc('bnr_auth_cancel_password_reset', { p_user_id: String(userId) });
}

async function rollbackEmployee(employeeId, email) {
  return rpc('bnr_auth_rollback_employee', {
    p_employee_id: String(employeeId),
    p_email: String(email || '')
  });
}

module.exports = {
  isConfigured: () => Boolean(getConfig()),
  findAccount,
  listEmployees,
  createEmployee,
  updateCredentials,
  issuePasswordReset,
  completePasswordReset,
  cancelPasswordReset,
  rollbackEmployee
};
