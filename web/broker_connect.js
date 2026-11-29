(function(){
'use strict';
const root=document.getElementById('brokerConnectRoot');if(!root)return;
const state={brokers:[],recycleBin:[],role:'',managerCanEdit:true,associateCanEdit:false,search:'',selectedLocation:'',selectedType:'all',filtersOpen:true,filter:'all'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(p,m='GET',b)=>{const headers={'Content-Type':'application/json'};const token=sessionStorage.getItem('bnr_session_token');if(token)headers.Authorization='Bearer '+token;const r=await fetch(p,{method:m,credentials:'same-origin',headers,...(b!==undefined?{body:JSON.stringify(b)}:{})});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false)throw new Error(d.error||'Request failed');return d;};
const admin=()=>['ADMIN','ROOT_ADMIN','ROOT ADMIN'].includes(state.role);
const edit=()=>admin()||(state.role==='MANAGER'&&state.managerCanEdit)||(state.role==='ASSOCIATE'&&state.associateCanEdit);
const digits=v=>String(v||'').replace(/\D/g,'');
const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
/* Broker Connect mobile polish: compact phonebook cards and clear controls */
(function(){const id='bnr-broker-connect-polish';if(document.getElementById(id))return;const st=document.createElement('style');st.id=id;st.textContent=`
#viewBrokerConnect .bc-search-line{margin:12px 0 10px!important}
#viewBrokerConnect label.bc-search{display:flex!important;align-items:center!important;gap:10px!important;width:100%!important;min-height:52px!important;padding:0 14px!important;border:1px solid rgba(222,234,250,.34)!important;border-radius:16px!important;background:#102846!important;box-shadow:none!important;overflow:hidden!important}
#viewBrokerConnect label.bc-search input,#viewBrokerConnect #bcSearch{display:block!important;flex:1 1 auto!important;width:100%!important;min-width:0!important;height:50px!important;padding:0!important;margin:0!important;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;color:#fff!important;font-size:15px!important;line-height:1.3!important;-webkit-appearance:none!important;appearance:none!important;opacity:1!important;text-shadow:none!important}
#viewBrokerConnect #bcSearch::placeholder{color:#b7c7dc!important;opacity:1!important}
#viewBrokerConnect #bcSearch:focus,#viewBrokerConnect #bcSearch:focus-visible{outline:0!important;border:0!important;box-shadow:none!important;background:transparent!important}
#viewBrokerConnect .bc-filter-row{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:9px!important;margin:10px 0 14px!important}
#viewBrokerConnect .bc-filter-chip{min-width:0!important;width:100%!important;display:flex!important;align-items:center!important;gap:6px!important;padding:0 9px!important;min-height:46px!important;border:1px solid rgba(224,190,119,.48)!important;border-radius:13px!important;background:#102846!important;box-shadow:none!important}
#viewBrokerConnect .bc-filter-chip select{min-width:0!important;flex:1 1 auto!important;width:100%!important;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;color:#fff!important;font-size:12px!important;padding:8px 0!important;appearance:auto!important;-webkit-appearance:menulist!important}
#viewBrokerConnect .bc-filter-chip select option{background:#102846!important;color:#fff!important}
#viewBrokerConnect .bc-permissions{display:none!important}
#viewBrokerConnect .bc-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:10px!important}
#viewBrokerConnect .bc-card{display:flex!important;align-items:center!important;min-height:104px!important;padding:11px 12px!important;border:1px solid rgba(230,190,111,.52)!important;border-radius:17px!important;background:linear-gradient(145deg,#173657,#0a1d35)!important;box-shadow:0 5px 15px rgba(0,0,0,.16)!important;touch-action:pan-y!important;user-select:none!important;-webkit-user-select:none!important}
#viewBrokerConnect .bc-card-main{display:flex!important;align-items:center!important;gap:12px!important;width:100%!important;min-width:0!important}
#viewBrokerConnect .bc-avatar-wrap{width:62px!important;flex:0 0 62px!important;display:flex!important;align-items:center!important;gap:5px!important}
#viewBrokerConnect .bc-avatar{width:54px!important;height:54px!important;flex:0 0 54px!important;border:2px solid #d9ad5c!important;border-radius:11px!important;background:#0b2340!important;color:#f4d58d!important;font-size:17px!important}
#viewBrokerConnect .bc-kind{font-size:9px!important;padding:3px 6px!important;border-radius:8px!important;background:#e5b94e!important;color:#15263d!important}
#viewBrokerConnect .bc-card-info{min-width:0!important;flex:1 1 auto!important;padding-left:10px!important;border-left:2px solid #e3b85e!important}
#viewBrokerConnect .bc-card h3{font-size:14px!important;line-height:1.25!important;color:#fff!important;white-space:normal!important;overflow-wrap:anywhere!important;margin:0 0 4px!important}
#viewBrokerConnect .bc-firm,#viewBrokerConnect .bc-meta{font-size:11px!important;line-height:1.35!important;color:#c4d2e3!important;overflow-wrap:anywhere!important}
#viewBrokerConnect .bc-hold-hint{display:block!important;margin-top:4px!important;font-size:9px!important;letter-spacing:.15px!important;color:#e6c57f!important;opacity:.76!important}
@media(max-width:700px){#viewBrokerConnect .bc-card-actions{display:none!important}}
.bc-longpress-backdrop{position:fixed!important;inset:0!important;z-index:99999!important;background:rgba(2,8,20,.48)!important;backdrop-filter:blur(3px)!important;-webkit-backdrop-filter:blur(3px)!important}
.bc-longpress-sheet{position:fixed!important;padding:12px!important;border:1px solid rgba(231,190,105,.78)!important;border-radius:16px!important;background:linear-gradient(145deg,#173657,#07182e)!important;box-shadow:0 16px 40px rgba(0,0,0,.42)!important;color:#fff!important}
.bc-sheet-title{font-size:13px!important;font-weight:800!important;color:#f5d38c!important;margin-bottom:9px!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
.bc-sheet-actions{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important}
.bc-sheet-action{display:flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;min-height:42px!important;border-radius:11px!important;text-decoration:none!important;font-size:12px!important;font-weight:800!important}
.bc-sheet-action img{width:19px!important;height:19px!important;object-fit:contain!important}
.bc-sheet-call{background:#102846!important;border:1px solid #d9ad5c!important;color:#f5d38c!important}
.bc-sheet-wa{background:#079b50!important;border:1px solid #3bd47b!important;color:#fff!important}
.bc-sheet-cancel{display:block!important;margin:8px auto 0!important;border:0!important;background:transparent!important;color:#cbd5e1!important;font-size:11px!important;padding:4px 12px!important}
.bc-sheet-empty{font-size:12px!important;color:#dbe5f2!important;margin:4px 0 8px!important}
@media(max-width:390px){#viewBrokerConnect .bc-card{padding:9px!important;gap:8px!important}#viewBrokerConnect .bc-avatar-wrap{width:56px!important;flex-basis:56px!important}#viewBrokerConnect .bc-avatar{width:49px!important;height:49px!important;flex-basis:49px!important}#viewBrokerConnect .bc-card-main{gap:8px!important}#viewBrokerConnect .bc-card h3{font-size:13px!important}}
`;document.head.appendChild(st);})();

async 
/* Recycle Bin: clear icon action and compact in-context back navigation */
.bc-overflow{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:48px!important;height:44px!important;border:1px solid rgba(225,190,112,.65)!important;border-radius:13px!important;background:linear-gradient(145deg,rgba(22,49,80,.88),rgba(7,24,45,.92))!important;color:#efc76f!important;font-size:24px!important;line-height:1!important;box-shadow:0 5px 14px rgba(0,0,0,.22)!important}
.bc-recycle-heading{position:relative!important;padding:8px 0 18px!important}
.bc-recycle-back{display:inline-flex!important;align-items:center!important;gap:7px!important;margin:0 0 18px!important;padding:9px 15px!important;border:1px solid rgba(225,190,112,.5)!important;border-radius:22px!important;background:rgba(18,42,70,.72)!important;color:#f2d18a!important;font-size:14px!important;font-weight:700!important}
.bc-recycle-heading h1{margin:0!important;color:#f4d28b!important}

function load(){root.innerHTML='<div class="bc-inline-loading"><span class="bc-loader"></span><span>Loading broker directory…</span></div>';try{const d=await api('/api/brokers');state.brokers=Array.isArray(d.brokers)?d.brokers:[];state.recycleBin=Array.isArray(d.recycleBin)?d.recycleBin:[];state.role=String(d.role||'').toUpperCase().replace(/[ -]/g,'_');state.managerCanEdit=d.managerCanEdit!==false;state.associateCanEdit=d.associateCanEdit===true;state.managerCanDelete=d.managerCanDelete===true;render();}catch(e){console.error('[BNR Broker Connect]',e);root.innerHTML='<div class="bc-state bc-state-error"><div class="bc-state-mark">!</div><h2>Broker Connect is temporarily unavailable</h2><p>'+esc(e.message)+'</p><button class="bc-add" id="bcRetry">↻ Retry Connection</button><small>Your other CRM modules and data remain unaffected.</small></div>';root.querySelector('#bcRetry')?.addEventListener('click',load);}}
function brokerLocations(b){return [...new Set([...String(b.location||'').split(/[,;|]/),...String(b.areas||'').split(/[,;|]/)].map(x=>String(x||'').trim()).filter(Boolean))];}
function locationMatches(b,selected){const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');return brokerLocations(b).some(x=>norm(x)===norm(selected));}
function locationSuggestions(q){const norm=x=>String(x||'').trim().toLowerCase();const all=[...new Set(state.brokers.flatMap(brokerLocations))].sort((a,b)=>a.localeCompare(b));return all.filter(x=>norm(x).includes(norm(q))).slice(0,8);}
function render(){
 const outerBack=document.querySelector('#viewBrokerConnect .bnr-context-back-row');if(outerBack)outerBack.style.removeProperty('display');
 if(state.editingBrokerId){const editing=state.brokers.find(x=>String(x.id)===String(state.editingBrokerId));if(editing){renderEditPage(editing);return;}state.editingBrokerId='';}
 const q=state.search.trim(),suggestions=q&&!state.selectedLocation?locationSuggestions(q):[];
 const locations=[...new Set(state.brokers.flatMap(brokerLocations))].sort((a,b)=>a.localeCompare(b));
 const brokerSegment=b=>[b.specialization,b.segment,b.category,b.propertyType,b.businessType,b.type].filter(Boolean).join(' ').trim().toLowerCase();
 let rows=state.brokers.filter(b=>!state.selectedLocation||locationMatches(b,state.selectedLocation));
 if(state.selectedType!=='all')rows=rows.filter(b=>brokerSegment(b).includes(state.selectedType));
 if(q)rows=rows.filter(b=>[b.name,b.firm,b.location,b.areas].join(' ').toLowerCase().includes(q.toLowerCase()));
 rows.sort((a,b)=>{const A=String(a.name||''),B=String(b.name||'');if(state.sort==='name-desc')return B.localeCompare(A);if(state.sort==='location')return String(a.location||'').localeCompare(String(b.location||''))||A.localeCompare(B);return A.localeCompare(B);});
 if(state.filter==='deleted'){const outerBack=document.querySelector('#viewBrokerConnect .bnr-context-back-row');if(outerBack)outerBack.style.display='none';root.innerHTML='<div class="bc-shell bc-recycle-shell"><header class="bc-recycle-heading"><button type="button" class="bc-recycle-back" id="bcRecycleBack" aria-label="Back to previous page">← Back</button><div class="bc-kicker">BOMBAY NEST REALITIES</div><h1>♻ Recycle Bin</h1><p>Restore broker contacts removed from the directory</p></header>'+deleted()+'</div>';root.querySelector('#bcRecycleBack')?.addEventListener('click',()=>{state.filter='all';render();});root.querySelectorAll('[data-restore]').forEach(b=>b.addEventListener('click',()=>restore(b.dataset.restore)));return;}
 let h='<div class="bc-shell"><header class="bc-page-heading"><div class="bc-page-brand"><img src="/assets/icons/bnr-call-headset.svg" alt="" aria-hidden="true"><div><h1>Broker Connect</h1><p>External Broker Network</p></div></div><div class="bc-count-pill" style="display:flex;align-items:center;gap:6px;padding:4px 0 4px 10px;border:0;border-left:1px solid rgba(225,190,112,.42);border-radius:0;background:transparent;box-shadow:none"><span>👥</span><strong style="font-size:22px;color:#f3c66a">'+rows.length+'</strong><small style="font-size:10px;color:#c4d2e3">brokers</small></div></header>';
 h+='<div class="bc-search-line"><div class="bc-search-wrap"><label class="bc-search"><span>⌕</span><input id="bcSearch" autocomplete="off" placeholder="Search Broker (Name, Company, Location…)" value="'+esc(state.search)+'"><button type="button" class="bc-clear-search" id="bcClear" '+(q?'':'hidden')+'>×</button></label>';
 if(suggestions.length)h+='<div class="bc-suggestions"><div class="bc-suggest-heading">SELECT OPERATING LOCATION</div>'+suggestions.map(x=>'<button type="button" class="bc-suggestion" data-location="'+esc(x)+'"><span>📍</span><b>'+esc(x)+'</b><span class="bc-suggest-arrow">›</span></button>').join('')+'</div>';
 h+='</div></div>';
 h+='<div class="bc-results-bar"><div class="bc-results-actions">'+(edit()?'<button class="bc-add" id="bcAdd">＋ Add Broker</button>':'')+(admin()?'<button class="bc-import" id="bcImport">⇧ Import</button><input id="bcFile" type="file" accept=".xlsx,.xls,.csv" hidden>':'')+(admin()?'<button class="bc-overflow" id="bcOverflow" aria-label="Open Recycle Bin" title="Recycle Bin">▣</button>':'')+'</div></div>';
 h+='<div class="bc-filter-row" id="bcFilterRow"><label class="bc-filter-chip"><span>📍</span><select id="bcLocationFilter"><option value="all">All Locations</option>'+locations.map(x=>'<option value="'+esc(x)+'" '+(state.selectedLocation===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><b>⌄</b></label><label class="bc-filter-chip"><span>▣</span><select id="bcTypeFilter"><option value="all">Residential &amp; Commercial</option><option value="residential" '+(state.selectedType==='residential'?'selected':'')+'>Residential</option><option value="commercial" '+(state.selectedType==='commercial'?'selected':'')+'>Commercial</option></select><b>⌄</b></label></div>';

 h+=rows.length?'<div class="bc-grid">'+rows.map(card).join('')+'</div>':'<div class="bc-empty"><div>⌕</div><h3>No matching brokers</h3><p>Try another broker name, firm or location.</p></div>';
 root.innerHTML=h+'<div class="bc-foot">BOMBAY NEST REALITIES <span>·</span> YOUR BROKER PHONEBOOK</div>';
 root.querySelector('#bcSearch')?.addEventListener('input',e=>{state.search=e.target.value;const p=e.target.selectionStart;render();const x=root.querySelector('#bcSearch');x?.focus();x?.setSelectionRange(p,p);});
 root.querySelector('#bcClear')?.addEventListener('click',()=>{state.search='';render();root.querySelector('#bcSearch')?.focus();});
 root.querySelectorAll('[data-location]').forEach(b=>b.addEventListener('click',()=>{state.selectedLocation=b.dataset.location;state.search='';render();}));
 root.querySelector('#bcLocationFilter')?.addEventListener('change',e=>{state.selectedLocation=e.target.value==='all'?'':e.target.value;render();});
 root.querySelector('#bcTypeFilter')?.addEventListener('change',e=>{state.selectedType=e.target.value;render();});
 root.querySelector('#bcAdd')?.addEventListener('click',()=>modal());
 root.querySelector('#bcOverflow')?.addEventListener('click',()=>{state.filter='deleted';render();});
 attachBrokerLongPress();
 root.querySelectorAll('[data-restore]').forEach(b=>b.addEventListener('click',()=>restore(b.dataset.restore)));
 root.querySelector('#bcImport')?.addEventListener('click',()=>root.querySelector('#bcFile').click());root.querySelector('#bcFile')?.addEventListener('change',e=>importFile(e.target.files?.[0]));
 root.querySelector('#bcManagerEdit')?.addEventListener('change',savePermissions);root.querySelector('#bcAssociateEdit')?.addEventListener('change',savePermissions);
}

let brokerPressTimer=null,brokerLongPressTriggered=false;
function closeBrokerActionSheet(){document.getElementById('bcLongPressSheet')?.remove();}
function openBrokerActionSheet(id,card){
 const broker=state.brokers.find(x=>String(x.id)===String(id));if(!broker||!card)return;
 closeBrokerActionSheet();
 const phone=digits(broker.phone),wa=phone.length===10?'91'+phone:phone;
 if(!phone){const note=document.createElement('div');note.id='bcLongPressSheet';note.className='bc-longpress-backdrop';note.innerHTML='<div class="bc-longpress-sheet"><div class="bc-sheet-title">'+esc(displayName(broker.name))+'</div><p class="bc-sheet-empty">No phone number saved for this broker.</p><button type="button" class="bc-sheet-cancel">Close</button></div>';note.addEventListener('click',e=>{if(e.target===note||e.target.closest('.bc-sheet-cancel'))closeBrokerActionSheet();});document.body.appendChild(note);return;}
 const width=Math.min(226,window.innerWidth-32),height=132,rect=card.getBoundingClientRect();
 const left=Math.max(16,Math.min(window.innerWidth-width-16,rect.left+(rect.width-width)/2));
 const top=rect.bottom+height+14<window.innerHeight?Math.min(window.innerHeight-height-12,rect.bottom+8):Math.max(12,rect.top-height-8);
 const backdrop=document.createElement('div');backdrop.id='bcLongPressSheet';backdrop.className='bc-longpress-backdrop';
 backdrop.innerHTML='<div class="bc-longpress-sheet" role="dialog" aria-modal="true" aria-label="Contact '+esc(displayName(broker.name))+'"><div class="bc-sheet-title">'+esc(displayName(broker.name))+'</div><div class="bc-sheet-actions"><a class="bc-sheet-action bc-sheet-call" href="tel:'+esc(phone)+'"><img src="/assets/icons/bnr-call-headset.svg" alt=""><span>Call</span></a><a class="bc-sheet-action bc-sheet-wa" href="https://wa.me/'+esc(wa)+'" target="_blank" rel="noopener"><img src="/assets/icons/bnr-whatsapp-premium.svg" alt=""><span>WhatsApp</span></a></div><button type="button" class="bc-sheet-cancel">Cancel</button></div>';
 backdrop.querySelector('.bc-longpress-sheet').style.cssText='position:fixed;left:'+left+'px;top:'+top+'px;width:'+width+'px';
 backdrop.addEventListener('click',e=>{if(e.target===backdrop||e.target.closest('.bc-sheet-cancel'))closeBrokerActionSheet();});
 backdrop.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>closeBrokerActionSheet()));
 document.body.appendChild(backdrop);
}
function attachBrokerLongPress(){
 root.querySelectorAll('.bc-card[data-broker-id]').forEach(card=>{
  card.addEventListener('pointerdown',e=>{
   if(e.target.closest('a,button,input,select,textarea'))return;
   if(brokerPressTimer)clearTimeout(brokerPressTimer);
   brokerPressTimer=setTimeout(()=>{brokerLongPressTriggered=true;openBrokerActionSheet(card.dataset.brokerId,card);},520);
  });
  ['pointerup','pointerleave','pointercancel'].forEach(type=>card.addEventListener(type,()=>{if(brokerPressTimer)clearTimeout(brokerPressTimer);brokerPressTimer=null;}));
  card.addEventListener('contextmenu',e=>{e.preventDefault();brokerLongPressTriggered=true;openBrokerActionSheet(card.dataset.brokerId,card);});
 });
}
root.addEventListener('click',e=>{if(!brokerLongPressTriggered)return;brokerLongPressTriggered=false;e.preventDefault();e.stopPropagation();},{capture:true});

function displayName(value){const raw=String(value||'').trim().replace(/\s*\([^)]*\)\s*/g,' ').replace(/\s+/g,' ');const parts=raw.split(' ').filter(Boolean);if(parts.length<=2)return raw;return parts[0]+' '+parts[parts.length-1];}
function card(b){const title=displayName(b.name),firm=String(b.firm||'').trim(),loc=String(b.location||b.areas||'').trim(),photo=String(b.photo||b.profilePhoto||b.avatarUrl||b.image||'').trim(),kind=String(b.type||b.contactType||'Broker').trim();return '<article class="bc-card" data-broker-id="'+esc(b.id)+'" aria-label="'+esc(title)+'. Long press for Call and WhatsApp actions"><div class="bc-card-main"><div class="bc-avatar-wrap"><div class="bc-avatar-frame"><div class="bc-avatar">'+(photo?'<img src="'+esc(photo)+'" alt="" loading="lazy">':esc(initials(title||'BNR')) )+'</div></div><span class="bc-kind">'+esc(kind)+'</span></div><div class="bc-card-info"><h3>'+esc(title)+'</h3>'+(firm?'<div class="bc-firm"><span>▦</span> '+esc(firm)+'</div>':'')+'<div class="bc-meta"><span class="bc-location-pin">📍</span><span>'+esc(loc||'Location not added')+'</span></div><small class="bc-hold-hint">Long press for contact</small></div></div></article>';}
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