(function(){
'use strict';
const root=document.getElementById('brokerConnectRoot');if(!root)return;
const state={brokers:[],recycleBin:[],role:'',managerCanEdit:true,associateCanEdit:false,search:'',selectedLocation:'',selectedType:'all',sort:'name-asc',filtersOpen:true,filter:'all'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(p,m='GET',b)=>{const headers={'Content-Type':'application/json'};const token=sessionStorage.getItem('bnr_session_token');if(token)headers.Authorization='Bearer '+token;const r=await fetch(p,{method:m,credentials:'same-origin',headers,...(b!==undefined?{body:JSON.stringify(b)}:{})});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false)throw new Error(d.error||'Request failed');return d;};
const admin=()=>['ADMIN','ROOT_ADMIN','ROOT ADMIN'].includes(state.role);
const edit=()=>admin()||(state.role==='MANAGER'&&state.managerCanEdit)||(state.role==='ASSOCIATE'&&state.associateCanEdit);
const digits=v=>String(v||'').replace(/\D/g,'');
const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
async function load(){root.innerHTML='<div class="bc-shell bc-loading-shell" role="status" aria-live="polite"><div class="bc-loading-heading"><span class="bc-loading-mark" aria-hidden="true">♧</span><span class="bc-loading-title"><strong>Broker Connect</strong><small>Loading broker directory…</small></span><span class="bc-loader" aria-hidden="true"></span></div><div class="bc-loading-search"></div><div class="bc-loading-actions"><i></i><i></i><i></i></div><div class="bc-loading-filters"><i></i><i></i><i></i></div><div class="bc-loading-card"></div><div class="bc-loading-card"></div></div>';try{const d=await api('/api/brokers');state.brokers=Array.isArray(d.brokers)?d.brokers:[];state.recycleBin=Array.isArray(d.recycleBin)?d.recycleBin:[];state.role=String(d.role||'').toUpperCase().replace(/[ -]/g,'_');state.managerCanEdit=d.managerCanEdit!==false;state.associateCanEdit=d.associateCanEdit===true;state.managerCanDelete=d.managerCanDelete===true;render();}catch(e){console.error('[BNR Broker Connect]',e);const rawMessage=String(e&&e.message||'');const message=/^(Request failed|Failed to fetch|Load failed)$/i.test(rawMessage)?'The secure broker storage connection is unavailable. The preview server needs its Supabase configuration restored.':rawMessage;root.innerHTML='<div class="bc-state bc-state-error"><div class="bc-state-mark">!</div><h2>Broker Connect is temporarily unavailable</h2><p>'+esc(message)+'</p><button class="bc-add" id="bcRetry">↻ Retry Connection</button><small>Your other CRM modules and data remain unaffected.</small></div>';root.querySelector('#bcRetry')?.addEventListener('click',load);}}
function brokerLocations(b){return [...new Set([...String(b.location||'').split(/[,;|]/),...String(b.areas||'').split(/[,;|]/)].map(x=>String(x||'').trim()).filter(Boolean))];}
function locationMatches(b,selected){const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');return brokerLocations(b).some(x=>norm(x)===norm(selected));}
function locationSuggestions(q){const norm=x=>String(x||'').trim().toLowerCase();const all=[...new Set(state.brokers.flatMap(brokerLocations))].sort((a,b)=>a.localeCompare(b));return all.filter(x=>norm(x).includes(norm(q))).slice(0,8);}
function render(){
 const outerBack=document.querySelector('#viewBrokerConnect .bnr-context-back-row');if(outerBack)outerBack.style.removeProperty('display');
 if(state.editingBrokerId){const editing=state.brokers.find(x=>String(x.id)===String(state.editingBrokerId));if(editing){renderEditPage(editing);return;}state.editingBrokerId='';}
 const q=state.search.trim(),suggestions=q&&!state.selectedLocation?locationSuggestions(q):[];
 const locations=[...new Set(state.brokers.flatMap(brokerLocations))].sort((a,b)=>a.localeCompare(b));
 const types=[...new Set(state.brokers.map(b=>String(b.type||b.contactType||'Broker').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 let rows=state.brokers.filter(b=>!state.selectedLocation||locationMatches(b,state.selectedLocation));
 if(state.selectedType!=='all')rows=rows.filter(b=>String(b.type||b.contactType||'Broker').trim()===state.selectedType);
 if(q)rows=rows.filter(b=>[b.name,b.firm,b.location,b.areas].join(' ').toLowerCase().includes(q.toLowerCase()));
 rows.sort((a,b)=>{const A=String(a.name||''),B=String(b.name||'');if(state.sort==='name-desc')return B.localeCompare(A);if(state.sort==='location')return String(a.location||'').localeCompare(String(b.location||''))||A.localeCompare(B);return A.localeCompare(B);});
 if(state.filter==='deleted'){root.innerHTML='<div class="bc-shell bc-recycle-shell"><button type="button" class="bc-back-directory" id="bcBackDirectory">← Back to Broker Directory</button><header class="bc-recycle-heading"><div class="bc-kicker">BOMBAY NEST REALITIES</div><h1>Recycle Bin</h1><p>Restore broker contacts removed from the directory</p></header>'+deleted()+'</div>';root.querySelector('#bcBackDirectory')?.addEventListener('click',()=>{state.filter='all';render();});root.querySelectorAll('[data-restore]').forEach(b=>b.addEventListener('click',()=>restore(b.dataset.restore)));return;}
 let h='<div class="bc-shell"><header class="bc-page-heading"><div class="bc-page-brand"><span class="bc-broker-mark" aria-hidden="true"><svg viewBox="0 0 64 64" focusable="false"><path d="M10 24 23 12l9 7 9-7 13 12-8 8-8-6-6 6-6-6-8 6z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="m22 33 9 9c2 2 5-1 3-3l-5-5m5 5 5 4c2 2 5-1 3-3l-4-4m4 4 3 3c2 2 5-1 3-3l-5-5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="m12 25-5 6 9 9 6-6M52 25l5 6-9 9-6-6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div class="bc-page-title"><h1>Broker Connect</h1><p>External Broker Network</p></div></div><div class="bc-count-pill"><span aria-hidden="true">👥</span><strong>' +rows.length+ '</strong><small>brokers</small></div></header>';
 h+='<div class="bc-search-line"><div class="bc-search-wrap"><label class="bc-search"><span>⌕</span><input id="bcSearch" autocomplete="off" placeholder="Search Broker (Name, Company, Location…)" value="'+esc(state.search)+'"><button type="button" class="bc-clear-search" id="bcClear" '+(q?'':'hidden')+'>×</button></label>';
 if(suggestions.length)h+='<div class="bc-suggestions"><div class="bc-suggest-heading">SELECT OPERATING LOCATION</div>'+suggestions.map(x=>'<button type="button" class="bc-suggestion" data-location="'+esc(x)+'"><span>📍</span><b>'+esc(x)+'</b><span class="bc-suggest-arrow">›</span></button>').join('')+'</div>';
 h+='</div></div>';
 h+='<div class="bc-results-bar"><div class="bc-results-actions">'+(edit()?'<button class="bc-add" id="bcAdd">＋ Add Broker</button>':'')+(admin()?'<button class="bc-import" id="bcImport">⇧ Import</button><input id="bcFile" type="file" accept=".xlsx,.xls,.csv" hidden>':'')+(admin()?'<button class="bc-overflow" id="bcOverflow" aria-label="More broker options">⋮</button>':'')+'</div></div>';
 h+='<div class="bc-filter-row" id="bcFilterRow" '+(state.filtersOpen?'':'hidden')+'><label class="bc-filter-chip"><span>📍</span><select id="bcLocationFilter"><option value="all">All Locations</option>'+locations.map(x=>'<option value="'+esc(x)+'" '+(state.selectedLocation===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><b>⌄</b></label><label class="bc-filter-chip"><span>▣</span><select id="bcTypeFilter"><option value="all">All Types</option>'+types.map(x=>'<option value="'+esc(x)+'" '+(state.selectedType===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><b>⌄</b></label><label class="bc-filter-chip"><span>↕</span><select id="bcSortFilter"><option value="name-asc" '+(state.sort==='name-asc'?'selected':'')+'>Name (A–Z)</option><option value="name-desc" '+(state.sort==='name-desc'?'selected':'')+'>Name (Z–A)</option><option value="location" '+(state.sort==='location'?'selected':'')+'>Location</option></select><b>⌄</b></label></div>';
 if(admin())h+='<details class="bc-permissions"><summary>⚙ Team permissions <span>Admin only</span></summary><div class="bc-permission-grid"><label><span><b>Manager — Add / Edit</b><small>Enabled by default</small></span><input type="checkbox" id="bcManagerEdit" '+(state.managerCanEdit?'checked':'')+'></label><label><span><b>Associate — Add / Edit</b><small>Disabled by default</small></span><input type="checkbox" id="bcAssociateEdit" '+(state.associateCanEdit?'checked':'')+'></label></div><p>All team members can search, Call and WhatsApp. Delete remains Admin-only.</p></details>';
 h+=rows.length?'<div class="bc-grid">'+rows.map(card).join('')+'</div>':'<div class="bc-empty"><div>⌕</div><h3>No matching brokers</h3><p>Try another broker name, firm or location.</p></div>';
 root.innerHTML=h+'<div class="bc-foot">BOMBAY NEST REALITIES <span>·</span> YOUR BROKER PHONEBOOK</div>';
 root.querySelector('#bcSearch')?.addEventListener('input',e=>{state.search=e.target.value;const p=e.target.selectionStart;render();const x=root.querySelector('#bcSearch');x?.focus();x?.setSelectionRange(p,p);});
 root.querySelector('#bcClear')?.addEventListener('click',()=>{state.search='';render();root.querySelector('#bcSearch')?.focus();});
 root.querySelectorAll('[data-location]').forEach(b=>b.addEventListener('click',()=>{state.selectedLocation=b.dataset.location;state.search='';render();}));
 root.querySelector('#bcFilterToggle')?.addEventListener('click',()=>{state.filtersOpen=!state.filtersOpen;render();});
 root.querySelector('#bcLocationFilter')?.addEventListener('change',e=>{state.selectedLocation=e.target.value==='all'?'':e.target.value;render();});
 root.querySelector('#bcTypeFilter')?.addEventListener('change',e=>{state.selectedType=e.target.value;render();});
 root.querySelector('#bcSortFilter')?.addEventListener('change',e=>{state.sort=e.target.value;render();});
 root.querySelector('#bcAdd')?.addEventListener('click',()=>modal());
 root.querySelector('#bcOverflow')?.addEventListener('click',()=>{state.filter='deleted';render();});
 attachBrokerTap();
 root.querySelectorAll('[data-restore]').forEach(b=>b.addEventListener('click',()=>restore(b.dataset.restore)));
 root.querySelector('#bcImport')?.addEventListener('click',()=>root.querySelector('#bcFile').click());root.querySelector('#bcFile')?.addEventListener('change',e=>importFile(e.target.files?.[0]));
 root.querySelector('#bcManagerEdit')?.addEventListener('change',savePermissions);root.querySelector('#bcAssociateEdit')?.addEventListener('change',savePermissions);
}

function closeBrokerActionSheet(){document.getElementById('bcLongPressSheet')?.remove();}
function openBrokerActionSheet(id){
 const broker=state.brokers.find(x=>String(x.id)===String(id));if(!broker)return;
 closeBrokerActionSheet();
 const phone=digits(broker.phone),wa=phone.length===10?'91'+phone:phone;
 const name=displayName(broker.name),location=String(broker.location||broker.areas||'Location not added').trim();
 const actions=phone
  ? '<a class="bc-connect-action bc-connect-call" href="tel:'+esc(phone)+'"><img src="/assets/icons/bnr-call-headset.svg" alt="" aria-hidden="true"><span>Call</span></a><a class="bc-connect-action bc-connect-whatsapp" href="https://wa.me/'+esc(wa)+'" target="_blank" rel="noopener"><img src="/assets/icons/bnr-whatsapp-premium.svg" alt="" aria-hidden="true"><span>WhatsApp</span></a>'
  : '<div class="bc-connect-unavailable">Contact number not available</div>';
 const manage=(edit()||admin())
  ? '<div class="bc-connect-manage">'+(edit()?'<button type="button" data-sheet-edit>✎ Edit Broker</button>':'')+(admin()?'<button type="button" data-sheet-delete>Delete</button>':'')+'</div>'
  : '';
 const backdrop=document.createElement('div');backdrop.id='bcLongPressSheet';backdrop.className='bc-connect-backdrop';
 backdrop.innerHTML='<section class="bc-connect-modal" role="dialog" aria-modal="true" aria-label="Connect with broker"><button type="button" class="bc-connect-close" aria-label="Close">×</button><div class="bc-connect-kicker">BROKER CONNECT</div><h2>'+esc(name)+'</h2><p class="bc-connect-location"><span aria-hidden="true">⌖</span> '+esc(location)+'</p><div class="bc-connect-actions">'+actions+'</div>'+manage+'</section>';
 backdrop.addEventListener('click',e=>{if(e.target===backdrop||e.target.closest('.bc-connect-close'))closeBrokerActionSheet();});
 backdrop.querySelector('[data-sheet-edit]')?.addEventListener('click',()=>{closeBrokerActionSheet();openEditPage(broker);});
 backdrop.querySelector('[data-sheet-delete]')?.addEventListener('click',()=>{closeBrokerActionSheet();del(broker.id);});
 document.body.appendChild(backdrop);
 backdrop.querySelector('.bc-connect-close')?.focus();
}
function attachBrokerTap(){
 root.querySelectorAll('.bc-card[data-broker-id]').forEach(card=>{
  card.setAttribute('role','button');card.setAttribute('tabindex','0');
  card.setAttribute('aria-label','Connect with '+(card.querySelector('h3')?.textContent||'broker'));
  card.addEventListener('click',e=>{
   if(e.target.closest('a,button,input,select,textarea'))return;
   openBrokerActionSheet(card.dataset.brokerId);
  });
  card.addEventListener('keydown',e=>{
   if((e.key==='Enter'||e.key===' ')&&!e.target.closest('a,button,input,select,textarea')){e.preventDefault();openBrokerActionSheet(card.dataset.brokerId);}
  });
 });
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeBrokerActionSheet();});
function displayName(value){const raw=String(value||'').trim().replace(/\s*\([^)]*\)\s*/g,' ').replace(/\s+/g,' ');const parts=raw.split(' ').filter(Boolean);if(parts.length<=2)return raw;return parts[0]+' '+parts[parts.length-1];}
function card(b){const title=displayName(b.name),loc=String(b.location||b.areas||'').trim(),phone=digits(b.phone),wa=phone.length===10?'91'+phone:phone;const actions=phone?'<div class="bc-reference-actions"><a class="bc-reference-action bc-reference-call" href="tel:'+esc(phone)+'" aria-label="Call '+esc(title)+'"><span aria-hidden="true">☎</span><small>Call</small></a><a class="bc-reference-action bc-reference-whatsapp" href="https://wa.me/'+esc(wa)+'" target="_blank" rel="noopener" aria-label="WhatsApp '+esc(title)+'"><span aria-hidden="true">◉</span><small>WhatsApp</small></a></div>':'<div class="bc-reference-no-phone">Contact number not added</div>';return '<article class="bc-card bc-reference-card" data-broker-id="'+esc(b.id)+'"><div class="bc-reference-info"><h3>'+esc(title)+'</h3><div class="bc-reference-location"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10.2c0 5.1-8 11.3-8 11.3S4 15.3 4 10.2a8 8 0 1 1 16 0Z"/><path d="m8.7 10.5 2.1 2.1 4.6-4.8"/></svg><span>'+esc(loc||'Location not added')+'</span></div></div>'+actions+'</article>';}
function deleted(){return state.recycleBin.length?'<div class="bc-grid">'+state.recycleBin.map(b=>'<article class="bc-card"><h3>'+esc(b.name)+'</h3><div class="bc-firm">'+esc(b.firm)+'</div><div class="bc-meta">'+esc(b.location)+'</div><button class="bc-more" data-restore="'+esc(b.id)+'">Restore</button></article>').join('')+'</div>':'<div class="bc-empty"><h3>Recycle bin is empty</h3></div>';}
async function savePermissions(){const p={managerCanEdit:!!root.querySelector('#bcManagerEdit')?.checked,associateCanEdit:!!root.querySelector('#bcAssociateEdit')?.checked};try{await api('/api/brokers/permissions','PATCH',p);state.managerCanEdit=p.managerCanEdit;state.associateCanEdit=p.associateCanEdit;render();}catch(e){alert(e.message);load();}}
async function star(id){const b=state.brokers.find(x=>x.id===id);if(!b)return;try{await api('/api/brokers','POST',{...b,favourite:!b.favourite});await load();}catch(e){alert(e.message);}}
async function del(id){if(!admin()||!confirm('Move this broker to the Recycle Bin?'))return;try{await api('/api/brokers/'+encodeURIComponent(id),'DELETE');await load();}catch(e){alert(e.message);}}
async function restore(id){try{await api('/api/brokers/'+encodeURIComponent(id)+'/restore','POST',{});await load();}catch(e){alert(e.message);}}

function openEditPage(b){
 if(!edit()||!b)return;
 state.editingBrokerId=String(b.id);
 renderEditPage(b);
}
function renderEditPage(b){
 const outerBack=document.querySelector('#viewBrokerConnect .bnr-context-back-row');if(outerBack)outerBack.style.display='none';
 root.innerHTML='<div class="bc-shell bc-edit-page"><header class="bc-edit-header"><button type="button" class="bc-back-directory" id="bcEditBack"><span aria-hidden="true">←</span> Broker Directory</button><div class="bc-edit-brandline"><span class="bc-edit-mark">BNR</span><span>BOMBAY NEST REALITIES</span></div><div class="bc-edit-heading"><div><div class="bc-edit-eyebrow">BROKER NETWORK</div><h1>Edit Broker</h1><p>Keep contact information accurate and up to date</p></div><span class="bc-edit-heading-icon" aria-hidden="true">✎</span></div></header><form class="bc-edit-form" id="bcEditForm"><div class="bc-edit-section-head"><div><h2>Broker details</h2><p>Update the details below</p></div><span class="bc-required-note">* Required</span></div><div class="bc-edit-fields"><label class="bc-edit-field"><span>Broker name <b>*</b></span><input name="name" required autocomplete="name" value="'+esc(b.name)+'" placeholder="Enter broker name"></label><label class="bc-edit-field"><span>Firm / company</span><input name="firm" autocomplete="organization" value="'+esc(b.firm)+'" placeholder="Enter firm or company name"></label><label class="bc-edit-field"><span>Mobile number <b>*</b></span><input name="phone" required inputmode="tel" autocomplete="tel" value="'+esc(b.phone)+'" placeholder="Enter mobile number"></label><label class="bc-edit-field"><span>Operating location <b>*</b></span><input name="location" required autocomplete="address-level2" value="'+esc(b.location||b.areas)+'" placeholder="e.g. Bandra West"></label></div><div class="bc-edit-actions"><button type="button" class="bc-cancel" id="bcEditCancel">Cancel</button><button class="bc-save" type="submit"><span>Save Changes</span><span aria-hidden="true">→</span></button></div></form><div class="bc-edit-footnote"><span>🔒</span> Broker information is saved securely to your directory</div></div>';
 const back=()=>{state.editingBrokerId='';const row=document.querySelector('#viewBrokerConnect .bnr-context-back-row');if(row)row.style.display='';render();};
 root.querySelector('#bcEditBack')?.addEventListener('click',back);
 root.querySelector('#bcEditCancel')?.addEventListener('click',back);
 root.querySelector('#bcEditForm')?.addEventListener('submit',async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget),p=Object.fromEntries(f.entries());p.id=b.id;
  const btn=root.querySelector('.bc-save');btn.disabled=true;btn.innerHTML='<span>Saving…</span>'; 
  try{await api('/api/brokers','POST',p);state.editingBrokerId='';const row=document.querySelector('#viewBrokerConnect .bnr-context-back-row');if(row)row.style.display='';state.selectedLocation='';state.search='';await load();}
  catch(err){alert(err.message);btn.disabled=false;btn.innerHTML='<span>Save Changes</span><span aria-hidden="true">→</span>';}
 });
 root.querySelector('[name=name]')?.focus();
}
function modal(b){
 if(b){openEditPage(b);return;}
 if(!edit())return;
 document.getElementById('bcModal')?.remove();
 const m=document.createElement('div');m.id='bcModal';m.className='bc-modal-backdrop';
 m.innerHTML='<form class="bc-modal"><div class="bc-modal-head"><div><div class="bc-kicker">BOMBAY NEST REALITIES</div><h2>Add broker</h2><p>Save only essential phonebook details.</p></div><button type="button" class="bc-close">×</button></div><div class="bc-form-grid"><label>Broker name *<input name="name" required placeholder="Enter broker name"></label><label>Firm name<input name="firm" placeholder="Firm / company (optional)"></label><label>Mobile number *<input name="phone" required inputmode="tel" placeholder="+91 98XXXXXXXX"></label><label>Operating location *<input name="location" required placeholder="e.g. Bandra West"></label></div><div class="bc-modal-actions"><button type="button" class="bc-cancel">Cancel</button><button class="bc-save" type="submit">Save Broker</button></div></form>';
 m.addEventListener('click',e=>{if(e.target===m||e.target.closest('.bc-close')||e.target.closest('.bc-cancel'))m.remove();});
 m.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.currentTarget).entries());const btn=m.querySelector('.bc-save');btn.disabled=true;btn.textContent='Saving…';try{await api('/api/brokers','POST',p);m.remove();state.selectedLocation='';state.search='';await load();}catch(err){alert(err.message);btn.disabled=false;btn.textContent='Save Broker';}});
 document.body.appendChild(m);m.querySelector('[name=phone]').focus();
}

async function importFile(file){if(!file||!admin())return;if(!window.XLSX){alert('Excel reader unavailable. Refresh and try again.');return;}try{const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}),rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});if(!rows.length)throw new Error('No rows found in this file.');const pick=(r,keys)=>{const k=Object.keys(r).find(x=>keys.includes(x.toLowerCase().replace(/[^a-z]/g,'')));return k?r[k]:'';};const data=rows.map(r=>({name:String(pick(r,['name','fullname','brokername','brokercompanyname','contactname'])||'').trim(),phone:String(pick(r,['phone','mobile','mobileno','phonenumber','contactnumber'])||'').trim(),firm:String(pick(r,['firm','company','agency','companyname'])||''),location:String(pick(r,['location','area','primaryarea','city'])||''),areas:String(pick(r,['areas','areasofoperation','operatingareas','localities'])||''),alternatePhone:String(pick(r,['alternatephone','alternatemobile','secondaryphone'])||''),specialization:String(pick(r,['specialization','category','segment'])||'General'),notes:String(pick(r,['notes','remarks','comment'])||'')})).filter(x=>x.name&&digits(x.phone).length>=10);if(!data.length)throw new Error('No valid contacts. Include Name and Phone/Mobile columns.');if(!confirm('Import '+data.length+' valid broker contacts? Duplicate mobile numbers will be skipped.'))return;let saved=0,failed=0;for(const row of data){try{await api('/api/brokers','POST',row);saved++;}catch(e){failed++;}}alert('Import complete. Saved: '+saved+'. Skipped/failed: '+failed+'.');await load();}catch(e){alert('Import failed: '+e.message);}}
window.renderBrokerConnect=load;
})();