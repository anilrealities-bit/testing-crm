'use strict';

// Server-only Supabase adapter for BNR Broker Connect.
// Uses the service-role key only on the server; never expose it to browser code.
const crypto = require('crypto');
const BASE = '/rest/v1';
function config() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) throw new Error('Supabase is not configured on this server.');
  return { url, key };
}
async function request(path, options = {}) {
  const c = config();
  const response = await fetch(c.url + BASE + path, {
    ...options,
    headers: {
      apikey: c.key, Authorization: 'Bearer ' + c.key,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.text();
  if (!response.ok) throw new Error('Supabase Broker Connect request failed (' + response.status + '): ' + body.slice(0, 240));
  return body ? JSON.parse(body) : null;
}
function clean(v, existing) {
  const s = x => String(x || '').trim();
  const name = s(v.name), phone = s(v.phone).replace(/[\s()-]/g, '');
  if (!name) throw new Error('Broker name is required.');
  if (!s(v.location || v.areas)) throw new Error('Operating location is required.');
  if (!/^\+?[0-9]{10,15}$/.test(phone)) throw new Error('Enter a valid mobile number (10–15 digits).');
  return {
    ...(existing || {}),
    id: s(v.id) || existing?.id || 'BRK-' + crypto.randomUUID(),
    name, phone, alternatePhone: s(v.alternatePhone), firm: s(v.firm),
    location: s(v.location), areas: s(v.areas), specialization: s(v.specialization),
    notes: s(v.notes), favourite: !!v.favourite,
    createdAt: existing?.createdAt || s(v.createdAt) || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}
async function list() {
  const [rows, settings] = await Promise.all([
    request('/broker_contacts?select=id,phone,data,deleted_at&order=updated_at.desc'),
    request('/broker_connect_settings?select=setting_key,setting_value&setting_key=in.(managerCanDelete,managerCanEdit,associateCanEdit)')
  ]);
  const brokers = [], recycleBin = [];
  for (const row of rows || []) {
    const item = row.data && typeof row.data === 'object' ? row.data : {};
    if (row.deleted_at) recycleBin.push({ ...item, deletedAt: row.deleted_at });
    else brokers.push(item);
  }
  const setting = key => (settings || []).find(x => x.setting_key === key)?.setting_value?.enabled === true;
  const managerEdit = (settings || []).find(x => x.setting_key === 'managerCanEdit')?.setting_value?.enabled;
  const associateEdit = (settings || []).find(x => x.setting_key === 'associateCanEdit')?.setting_value?.enabled;
  return { brokers, recycleBin, managerCanDelete: setting('managerCanDelete'), managerCanEdit: managerEdit !== false, associateCanEdit: associateEdit === true };
}
async function exists(id) {
  const rows = await request('/broker_contacts?select=id,deleted_at&id=eq.' + encodeURIComponent(String(id || '')) + '&limit=1');
  return !!(rows && rows[0] && !rows[0].deleted_at);
}
async function save(input) {
  const id = String(input.id || '').trim();
  let existing = null;
  if (id) {
    const found = await request('/broker_contacts?select=id,data,deleted_at&id=eq.' + encodeURIComponent(id) + '&limit=1');
    if (found?.[0] && !found[0].deleted_at) existing = found[0].data;
  }
  const broker = clean(input, existing);
  const duplicates = await request('/broker_contacts?select=id&phone=eq.' + encodeURIComponent(broker.phone) + '&deleted_at=is.null&limit=2');
  if ((duplicates || []).some(x => x.id !== broker.id)) throw new Error('This mobile number is already saved.');
  await request('/broker_contacts?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: broker.id, phone: broker.phone, data: broker, deleted_at: null, updated_at: new Date().toISOString() })
  });
  return broker;
}
async function setPermissions(values = {}) {
  const settingsToSave = {
    managerCanEdit: values.managerCanEdit !== false,
    associateCanEdit: values.associateCanEdit === true
  };
  if (typeof values.managerCanDelete === 'boolean') {
    settingsToSave.managerCanDelete = values.managerCanDelete;
  }
  const entries = Object.entries(settingsToSave);
  for (const [setting_key, enabled] of entries) {
    await request('/broker_connect_settings?on_conflict=setting_key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ setting_key, setting_value: { enabled }, updated_at: new Date().toISOString() }) });
  }
  return { managerCanDelete: values.managerCanDelete === true, managerCanEdit: values.managerCanEdit !== false, associateCanEdit: values.associateCanEdit === true };
}
async function setManagerDelete(enabled) {
  await request('/broker_connect_settings?on_conflict=setting_key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ setting_key: 'managerCanDelete', setting_value: { enabled: enabled === true }, updated_at: new Date().toISOString() })
  });
  return enabled === true;
}
async function remove(id) {
  const found = await request('/broker_contacts?select=id,data,deleted_at&id=eq.' + encodeURIComponent(String(id)) + '&deleted_at=is.null&limit=1');
  if (!found?.[0]) throw new Error('Broker not found.');
  const now = new Date().toISOString();
  await request('/broker_contacts?id=eq.' + encodeURIComponent(String(id)), {
    method: 'PATCH', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ deleted_at: now, updated_at: now })
  });
  return { ...found[0].data, deletedAt: now };
}
async function restore(id) {
  const found = await request('/broker_contacts?select=id,data,deleted_at&id=eq.' + encodeURIComponent(String(id)) + '&deleted_at=not.is.null&limit=1');
  if (!found?.[0]) throw new Error('Deleted broker not found.');
  const phone = found[0].data?.phone;
  const dup = await request('/broker_contacts?select=id&phone=eq.' + encodeURIComponent(phone) + '&deleted_at=is.null&limit=1');
  if (dup?.length) throw new Error('A broker with this mobile number already exists.');
  await request('/broker_contacts?id=eq.' + encodeURIComponent(String(id)), {
    method: 'PATCH', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ deleted_at: null, updated_at: new Date().toISOString() })
  });
  return found[0].data;
}
module.exports = { list, save, exists, remove, restore, setManagerDelete, setPermissions };
