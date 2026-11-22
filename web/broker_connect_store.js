'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'broker_contacts_store.json');
function read() {
  try { const v=JSON.parse(fs.readFileSync(FILE,'utf8')); return { brokers:Array.isArray(v.brokers)?v.brokers:[], managerCanDelete:v.managerCanDelete===true, recycleBin:Array.isArray(v.recycleBin)?v.recycleBin:[] }; }
  catch(e) { if(e.code==='ENOENT') return {brokers:[],managerCanDelete:false,recycleBin:[]}; throw e; }
}
function write(data) {
  const tmp=FILE+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(data,null,2),{mode:0o600});
  fs.renameSync(tmp,FILE);
}
function clean(v, existing) {
  const s=x=>String(x||'').trim();
  const name=s(v.name), phone=s(v.phone).replace(/[\s()-]/g,'');
  if(!name) throw new Error('Broker name is required.');
  if(!/^\+?[0-9]{10,15}$/.test(phone)) throw new Error('Enter a valid mobile number (10–15 digits).');
  return {...(existing||{}),id:s(v.id)||existing?.id||'BRK-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase(),name,phone,alternatePhone:s(v.alternatePhone),firm:s(v.firm),location:s(v.location),areas:s(v.areas),specialization:s(v.specialization),notes:s(v.notes),favourite:!!v.favourite,createdAt:existing?.createdAt||s(v.createdAt)||new Date().toISOString(),updatedAt:new Date().toISOString()};
}
function list(){return read();}
function save(input){
 const d=read(); const existing=d.brokers.find(x=>x.id===String(input.id||'')); const b=clean(input,existing);
 if(d.brokers.some(x=>x.phone===b.phone && x.id!==b.id)) throw new Error('This mobile number is already saved.');
 const i=d.brokers.findIndex(x=>x.id===b.id);
 if(i>=0)d.brokers[i]=b; else d.brokers.unshift(b);
 write(d); return b;
}
function remove(id){const d=read(),i=d.brokers.findIndex(x=>x.id===String(id));if(i<0)throw new Error('Broker not found.');const [b]=d.brokers.splice(i,1);d.recycleBin.unshift({...b,deletedAt:new Date().toISOString()});write(d);return b;}
function restore(id){const d=read(),i=d.recycleBin.findIndex(x=>x.id===String(id));if(i<0)throw new Error('Deleted broker not found.');const [b]=d.recycleBin.splice(i,1);if(d.brokers.some(x=>x.phone===b.phone))throw new Error('A broker with this mobile number already exists.');delete b.deletedAt;d.brokers.unshift(b);write(d);return b;}
function setManagerDelete(value){const d=read();d.managerCanDelete=!!value;write(d);return d.managerCanDelete;}
module.exports={list,save,remove,restore,setManagerDelete};
