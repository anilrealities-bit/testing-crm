'use strict';
const BASE='/rest/v1';
const DEFAULTS={
  MANAGER:{leads:{view:true,delete:true},inventory:{view:true,create:true,edit:true,delete:false},brokers:{view:true,create:true,edit:true,delete:false},team:{view:true,manage:false},reports:{view:true},attendance:{view:true}},
  ASSOCIATE:{leads:{view:true,delete:false},inventory:{view:true,create:false,edit:false,delete:false},brokers:{view:true,create:false,edit:false,delete:false},team:{view:false,manage:false},reports:{view:false},attendance:{view:true}}
};
const MODULES=[
  {key:'leads',label:'Leads',actions:['view','delete']},
  {key:'inventory',label:'Inventory',actions:['view','create','edit','delete']},
  {key:'brokers',label:'Broker Connect',actions:['view','create','edit','delete']},
  {key:'attendance',label:'Attendance & Activity',actions:['view']}
];
function cfg(){
  const rawUrl=String(process.env.SUPABASE_URL||'').trim();
  const url=rawUrl.endsWith('/')?rawUrl.slice(0,-1):rawUrl;
  const key=String(process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
  if(!url||!key)throw new Error('Supabase server configuration missing');
  return{url,key};
}
async function request(path,options){
  const c=cfg(),o=options||{};
  const r=await fetch(c.url+BASE+path,{method:o.method||'GET',headers:Object.assign({apikey:c.key,Authorization:'Bearer '+c.key,'Content-Type':'application/json'},o.headers||{}),body:o.body});
  const t=await r.text();
  if(!r.ok)throw new Error('Control access storage error '+r.status);
  return t?JSON.parse(t):null;
}
function role(r){
  const v=String(r||'').toUpperCase().trim().replace(/[ -]+/g,'_');
  return v==='ADMIN'||v==='ROOT_ADMIN'?'ADMIN':v==='MANAGER'?'MANAGER':'ASSOCIATE';
}
function sanitize(doc){
  const out={roles:{},users:{}};
  ['MANAGER','ASSOCIATE'].forEach(r=>{
    out.roles[r]={};
    Object.keys(DEFAULTS[r]).forEach(m=>{
      out.roles[r][m]={};
      Object.keys(DEFAULTS[r][m]).forEach(a=>{const saved=doc&&doc.roles&&doc.roles[r]&&doc.roles[r][m]&&doc.roles[r][m][a];out.roles[r][m][a]=typeof saved==='boolean'?saved:!!DEFAULTS[r][m][a];});
    });
  });
  const users=doc&&doc.users&&typeof doc.users==='object'?doc.users:{};
  Object.keys(users).forEach(id=>{
    if(!id||id.length>128)return;
    const entry=users[id]&&typeof users[id]==='object'?users[id]:{};
    out.users[id]={};
    MODULES.forEach(mod=>{
      const source=entry[mod.key]&&typeof entry[mod.key]==='object'?entry[mod.key]:{};
      const actions={};
      mod.actions.forEach(action=>{const value=source[action];if(value==='ALLOW'||value==='DENY')actions[action]=value;});
      if(Object.keys(actions).length)out.users[id][mod.key]=actions;
    });
    if(!Object.keys(out.users[id]).length)delete out.users[id];
  });
  return out;
}
async function get(){
  const rows=await request('/bnr_crm_control?select=setting_value&setting_key=eq.permissions&limit=1');
  return sanitize(rows&&rows[0]?rows[0].setting_value:null);
}
async function audit(actor,details){
  const c=cfg();
  const row={actor_id:String(actor.agentId||'unknown'),actor_name:String(actor.user&&actor.user.name||''),action:'UPDATE_INDIVIDUAL_PERMISSION',target_type:'EMPLOYEE',target_id:String(details.userId||''),details,created_at:new Date().toISOString()};
  const r=await fetch(c.url+BASE+'/bnr_crm_access_audit',{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+c.key,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(row)});
  if(!r.ok)throw new Error('Audit write failed');
}
async function saveIndividuals(changes,actor){
  if(!Array.isArray(changes)||!changes.length||changes.length>500)throw new Error('Provide valid permission changes.');
  const safe=await get();
  const auditChanges=[];
  changes.forEach(payload=>{
  const userId=String(payload&&payload.userId||'').trim();
  const moduleName=String(payload&&payload.module||'').trim();
  const action=String(payload&&payload.action||'').trim();
  const effect=String(payload&&payload.effect||'').trim().toUpperCase();
  const mod=MODULES.find(x=>x.key===moduleName);
  if(!userId||userId.length>128||!mod||!mod.actions.includes(action)||!['ALLOW','DENY','DEFAULT'].includes(effect))throw new Error('Invalid permission change.');
  if(!safe.users[userId])safe.users[userId]={};
  if(effect==='DEFAULT'){
    if(safe.users[userId][moduleName])delete safe.users[userId][moduleName][action];
    if(safe.users[userId][moduleName]&&!Object.keys(safe.users[userId][moduleName]).length)delete safe.users[userId][moduleName];
    if(!Object.keys(safe.users[userId]).length)delete safe.users[userId];
  }else{
    if(!safe.users[userId][moduleName])safe.users[userId][moduleName]={};
    safe.users[userId][moduleName][action]=effect;
  }
  auditChanges.push({userId,targetName:String(payload.targetName||userId),targetRole:role(payload.targetRole),module:moduleName,action,effect});
  });
  await request('/bnr_crm_control?on_conflict=setting_key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({setting_key:'permissions',setting_value:safe,updated_at:new Date().toISOString(),updated_by:String(actor.agentId||'')})});
  await audit(actor,{changes:auditChanges});
  return safe;
}
async function saveIndividual(payload,actor){return saveIndividuals([payload],actor);}
function can(session,doc,moduleName,action){
  const r=role(session&&session.role);
  if(r==='ADMIN')return true;
  const id=String(session&&((session.user&&session.user.id)||session.agentId)||'');
  const override=doc&&doc.users&&doc.users[id]&&doc.users[id][moduleName]&&doc.users[id][moduleName][action];
  if(override==='ALLOW')return true;
  if(override==='DENY')return false;
  return !!(doc&&doc.roles&&doc.roles[r]&&doc.roles[r][moduleName]&&doc.roles[r][moduleName][action]===true);
}
async function history(){
  return request('/bnr_crm_access_audit?select=id,actor_id,actor_name,action,target_type,target_id,details,created_at&order=created_at.desc&limit=50');
}
module.exports={get,saveIndividual,saveIndividuals,can,history,role,MODULES,DEFAULTS,sanitize};
