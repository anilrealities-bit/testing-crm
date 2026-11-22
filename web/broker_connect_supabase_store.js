'use strict';

const path = require('path');
const crypto = require('crypto');
const { createJsonFileStore } = require('./persistence_adapter');

const FILE = path.resolve(__dirname, 'broker_connect_store.json');
const valid = value => Boolean(value && typeof value === 'object' && Array.isArray(value.brokers) && Array.isArray(value.recycleBin) && value.permissions && typeof value.permissions === 'object');
const file = createJsonFileStore({ filePath: FILE, validate: valid });
const defaults = () => ({ brokers: [], recycleBin: [], permissions: { managerCanEdit: true, associateCanEdit: false, managerCanDelete: false } });
function read() { const value = file.read(null); if (value !== null) return value; const initial = defaults(); file.write(initial); return initial; }
function write(value) { file.write(value); return value; }
function clean(input, existing) {
  const value = input && typeof input === 'object' ? input : {};
  const phone = String(value.phone || '').replace(/[\\s()-]/g, '');
  const location = String(value.location || value.areas || '').trim();
  if (!phone || !/^\\+?[0-9]{10,15}$/.test(phone)) throw new Error('Enter a valid mobile number (10–15 digits).');
  if (!location) throw new Error('Operating location is required.');
  return { ...(existing || {}), id: String(value.id || existing?.id || ('BRK-' + crypto.randomUUID())).trim(), name: String(value.name || '').trim(), firm: String(value.firm || '').trim(), phone, location, areas: String(value.areas || '').trim(), alternatePhone: String(value.alternatePhone || '').trim(), createdAt: existing?.createdAt || value.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
}
function list() { const s=read(); return { brokers:s.brokers, recycleBin:s.recycleBin, ...s.permissions }; }
function save(input) { const s=read(), id=String(input?.id || '').trim(), index=s.brokers.findIndex(x=>x.id===id), existing=index>=0?s.brokers[index]:null, broker=clean(input,existing); if(s.brokers.some(x=>x.phone===broker.phone && x.id!==broker.id)) throw new Error('This mobile number is already saved.'); if(index>=0)s.brokers[index]=broker; else s.brokers.unshift(broker); write(s); return broker; }
function setPermissions(values={}) { const s=read(); s.permissions.managerCanEdit=values.managerCanEdit!==false; s.permissions.associateCanEdit=values.associateCanEdit===true; if(typeof values.managerCanDelete==='boolean')s.permissions.managerCanDelete=values.managerCanDelete; write(s); return s.permissions; }
function setManagerDelete(enabled) { const s=read(); s.permissions.managerCanDelete=enabled===true; write(s); return s.permissions.managerCanDelete; }
function remove(id) { const s=read(), i=s.brokers.findIndex(x=>x.id===String(id)); if(i<0)throw new Error('Broker not found.'); const [b]=s.brokers.splice(i,1); s.recycleBin.unshift({...b,deletedAt:new Date().toISOString()}); write(s); return b; }
function restore(id) { const s=read(), i=s.recycleBin.findIndex(x=>x.id===String(id)); if(i<0)throw new Error('Deleted broker not found.'); const b=s.recycleBin[i]; if(s.brokers.some(x=>x.phone===b.phone))throw new Error('A broker with this mobile number already exists.'); s.recycleBin.splice(i,1); const {deletedAt,...rest}=b; s.brokers.unshift(rest); write(s); return rest; }
module.exports={list,save,remove,restore,setManagerDelete,setPermissions,FILE};
