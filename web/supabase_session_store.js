'use strict';

// Supabase-backed BNR session persistence.
// This module is server-only. Never expose SUPABASE_SERVICE_ROLE_KEY to browser code.
const crypto = require('crypto');

const TABLE_URL = '/rest/v1/auth_sessions';

function getConfig() {
  const baseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) return null;
  return { baseUrl, serviceKey };
}

function tokenDigest(token) {
  if (!token || typeof token !== 'string') throw new Error('A valid session token is required.');
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function sessionToRow(session) {
  return {
    token_hash: tokenDigest(session.token),
    user_id: String(session.agentId || session.user?.id || ''),
    user_name: String(session.user?.name || ''),
    user_role: String(session.role || session.user?.role || ''),
    user_email: session.user?.email || null,
    user_phone: session.user?.phone || null,
    user_avatar: session.user?.avatar || null,
    device: String(session.device || 'Web Portal'),
    login_at: new Date(Number(session.loginAtMs) || Date.now()).toISOString(),
    expires_at: new Date(Number(session.expiresAt)).toISOString(),
    revoked_at: null
  };
}

async function request(path, options = {}) {
  const config = getConfig();
  if (!config) return { configured: false, data: null };
  const response = await fetch(config.baseUrl + path, {
    ...options,
    headers: {
      apikey: config.serviceKey,
      Authorization: 'Bearer ' + config.serviceKey,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error('Supabase session store request failed (' + response.status + '): ' + body.slice(0, 300));
  }
  return { configured: true, data: body ? JSON.parse(body) : null };
}

async function saveSession(session) {
  const row = sessionToRow(session);
  const result = await request(TABLE_URL + '?on_conflict=token_hash', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row)
  });
  return result.configured;
}

async function findSession(token) {
  const hash = tokenDigest(token);
  const query = '?select=token_hash,user_id,user_name,user_role,user_email,user_phone,user_avatar,device,login_at,expires_at,revoked_at&token_hash=eq.' + hash + '&revoked_at=is.null&expires_at=gt.' + encodeURIComponent(new Date().toISOString()) + '&limit=1';
  const result = await request(TABLE_URL + query, { method: 'GET' });
  if (!result.configured) return null;
  const row = Array.isArray(result.data) ? result.data[0] : null;
  if (!row) return null;
  return {
    token,
    user: {
      id: row.user_id,
      name: row.user_name,
      role: row.user_role,
      email: row.user_email,
      phone: row.user_phone,
      avatar: row.user_avatar
    },
    agentId: row.user_id,
    role: row.user_role,
    device: row.device,
    loginAtMs: Date.parse(row.login_at),
    expiresAt: Date.parse(row.expires_at)
  };
}

async function revokeSession(token) {
  const hash = tokenDigest(token);
  const result = await request(TABLE_URL + '?token_hash=eq.' + hash + '&revoked_at=is.null', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ revoked_at: new Date().toISOString() })
  });
  return result.configured;
}

module.exports = { isConfigured: () => Boolean(getConfig()), tokenDigest, saveSession, findSession, revokeSession };
